import { randomBytes } from "node:crypto";
import { buildPartySlides, DEFAULT_REEL_TIMINGS, extractMemberStats } from "./slides.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_RE = /^[A-Z0-9]{4,10}$/;

function generateCode() {
  const bytes = randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

const randomToken = () => randomBytes(16).toString("hex");

export function normalizePartyCode(raw) {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

export function sanitizePartyName(raw, hostName) {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return `${hostName}'s Party`;
  }
  const clean = String(raw).trim().replace(/\s+/g, " ");
  if (clean.length > 48) return null;
  return clean;
}

function pollOutcome(party, slide) {
  const rightVoters = [];
  const wrongVoters = [];
  const missedVoters = [];
  for (const m of party.members) {
    const choice = slide.votes[m.id];
    if (!choice) missedVoters.push(m.username);
    else if (slide.winners.includes(choice)) rightVoters.push(m.username);
    else wrongVoters.push(m.username);
  }
  return { rightVoters, wrongVoters, missedVoters };
}

function computeOracle(party) {
  const polls = party.slides.filter((s) => s.type === "party-poll" && s.revealed);
  const scores = {};
  for (const m of party.members) scores[m.id] = 0;
  for (const poll of polls) {
    for (const [voterId, target] of Object.entries(poll.votes)) {
      if (poll.winners.includes(target) && voterId in scores) {
        scores[voterId]++;
      }
    }
  }
  const best = Math.max(0, ...Object.values(scores));
  const oracleWinners = best > 0
    ? party.members.filter((m) => scores[m.id] === best).map((m) => m.username)
    : [];
  return { scores, oracleWinners };
}

export function publicPartyView(party) {
  const members = party.members.map(({ id, username, name, avatarUrl, isHost, joinedAt }) => ({
    id,
    username,
    name,
    avatarUrl,
    isHost,
    joinedAt,
  }));

  const slides = party.status === "playing"
    ? party.slides.map((slide) => {
        if (slide.type === "party-poll") {
          const base = {
            id: slide.id,
            type: slide.type,
            title: slide.title,
            question: slide.question,
            unit: slide.unit,
            place: slide.place ?? 1,
            revealed: slide.revealed,
            votes: { ...slide.votes },
          };
          if (slide.revealed) {
            base.ranking = slide.ranking;
            base.winners = slide.winners;
            Object.assign(base, pollOutcome(party, slide));
          }
          return base;
        }
        if (slide.type === "party-finale") {
          const { scores, oracleWinners } = computeOracle(party);
          return {
            ...slide,
            scores,
            oracleWinners,
            awards: party.slides
              .filter((s) => s.type === "party-award")
              .map(({ username, name, avatarUrl, award }) => ({ username, name, avatarUrl, award })),
          };
        }
        return slide;
      })
    : [];

  return {
    code: party.code,
    name: party.name,
    year: party.year,
    status: party.status,
    slideIndex: party.slideIndex,
    paused: Boolean(party.paused),
    phaseEndsAt: party.phaseEndsAt ?? null,
    phaseDurationMs: party.phaseDurationMs ?? null,
    hostMemberId: party.hostMemberId,
    createdAt: party.createdAt,
    maxMembers: party.maxMembers,
    members,
    slides,
  };
}

export function createPartyStore({
  max = 500,
  ttlMs = 12 * 3600_000,
  maxMembers = 16,
  maxStreamsPerParty = 64,
  maxStreams = 5000,
  clock = Date.now,
  autoAdvance = true,
  timings = DEFAULT_REEL_TIMINGS,
} = {}) {
  const parties = new Map();

  function clearTimer(party) {
    if (party.timer) {
      clearTimeout(party.timer);
      party.timer = null;
    }
  }

  // Drops a party and ends its open event streams so sockets and keepalive timers don't outlive it.
  function drop(code, party) {
    clearTimer(party);
    for (const res of party.subscribers) res.end?.();
    party.subscribers.clear();
    parties.delete(code);
  }

  function purgeExpired() {
    const now = clock();
    for (const [code, party] of parties) if (now >= party.expiresAt) drop(code, party);
  }
  setInterval(purgeExpired, 60_000).unref?.();

  function broadcast(party) {
    if (!party.subscribers.size) return;
    const payload = `event: party\ndata: ${JSON.stringify(publicPartyView(party))}\n\n`;
    for (const res of party.subscribers) {
      if (res.writableEnded || res.destroyed) {
        party.subscribers.delete(res);
        continue;
      }
      try {
        res.write(payload);
      } catch {
        party.subscribers.delete(res);
      }
    }
  }

  function scheduleSlideTimer(party) {
    clearTimer(party);
    party.phaseEndsAt = null;
    party.phaseDurationMs = null;
    if (!autoAdvance || party.paused || party.status !== "playing") return;
    const slide = party.slides[party.slideIndex];
    if (!slide) return;

    const voting = slide.type === "party-poll" && !slide.revealed;
    const ms = voting ? (slide.voteDurationMs ?? timings.voteMs)
      : slide.type === "party-poll" ? (slide.revealDurationMs ?? timings.revealMs) : slide.durationMs;
    if (!ms || ms <= 0) return;
    if (!voting && party.slideIndex >= party.slides.length - 1) return;

    party.phaseDurationMs = ms;
    party.phaseEndsAt = new Date(clock() + ms).toISOString();
    party.timer = setTimeout(() => {
      if (parties.has(party.code)) endPhase(party);
    }, ms);
    party.timer.unref?.();
  }

  // Ends the current phase: closes an open poll, otherwise moves to the next slide.
  function endPhase(party) {
    if (party.status !== "playing" || party.paused || !party.phaseEndsAt) return;
    const slide = party.slides[party.slideIndex];
    if (!slide) return;
    if (slide.type === "party-poll" && !slide.revealed) slide.revealed = true;
    else if (party.slideIndex < party.slides.length - 1) party.slideIndex += 1;
    else return;
    scheduleSlideTimer(party);
    broadcast(party);
  }

  // Timers can be late or lost (a frozen instance, a restart): any read moves an overdue phase on.
  function catchUp(party) {
    if (party.phaseEndsAt && clock() >= Date.parse(party.phaseEndsAt)) endPhase(party);
  }

  function get(rawCode) {
    const code = normalizePartyCode(rawCode);
    if (!code) return null;
    const party = parties.get(code);
    if (!party) return null;
    if (clock() >= party.expiresAt) {
      drop(code, party);
      return null;
    }
    catchUp(party);
    return party;
  }

  function createMember(wrap, isHost, now) {
    return {
      id: `m_${randomBytes(6).toString("hex")}`,
      token: randomToken(),
      username: wrap.username,
      name: wrap.summary.name,
      avatarUrl: wrap.summary.avatarUrl,
      isHost,
      joinedAt: new Date(now).toISOString(),
      stats: extractMemberStats(wrap),
    };
  }

  // Returns null when full: live parties are never evicted to make room.
  function create({ partyName, year, wrap }) {
    purgeExpired();
    if (parties.size >= max) return null;
    let code = generateCode();
    while (parties.has(code)) code = generateCode();
    const now = clock();
    const host = createMember(wrap, true, now);
    const party = {
      code,
      name: partyName,
      year,
      status: "lobby",
      slideIndex: 0,
      paused: false,
      phaseEndsAt: null,
      phaseDurationMs: null,
      timer: null,
      hostMemberId: host.id,
      hostToken: randomToken(),
      createdAt: new Date(now).toISOString(),
      expiresAt: now + ttlMs,
      maxMembers,
      members: [host],
      slides: [],
      subscribers: new Set(),
    };
    parties.set(code, party);
    return { party, member: host, hostToken: party.hostToken };
  }

  function canJoin(party, username) {
    if (party.status !== "lobby") return { error: { status: 400, code: "PARTY_ALREADY_STARTED", message: "This party has already started." } };
    if (party.members.some((m) => m.username.toLowerCase() === username.toLowerCase())) {
      return { error: { status: 400, code: "ALREADY_JOINED", field: "username", message: `@${username} is already in this party.` } };
    }
    if (party.members.length >= party.maxMembers) {
      return { error: { status: 400, code: "PARTY_FULL", message: "This party is full." } };
    }
    return { ok: true };
  }

  function join(party, wrap) {
    const check = canJoin(party, wrap.username);
    if (check.error) return check;
    const member = createMember(wrap, false, clock());
    party.members.push(member);
    party.expiresAt = clock() + ttlMs;
    broadcast(party);
    return { member };
  }

  function start(party, hostToken) {
    if (hostToken !== party.hostToken) return { error: { status: 403, code: "HOST_ONLY", message: "Only the host can start the party." } };
    party.slides = buildPartySlides(party, timings);
    party.status = "playing";
    party.slideIndex = 0;
    party.paused = false;
    party.expiresAt = clock() + ttlMs;
    scheduleSlideTimer(party);
    broadcast(party);
    return { party };
  }

  function setSlide(party, hostToken, slideIndex) {
    if (hostToken !== party.hostToken) return { error: { status: 403, code: "HOST_ONLY", message: "Only the host can change slides." } };
    if (party.status !== "playing" || !Number.isInteger(slideIndex) || slideIndex < 0 || slideIndex >= party.slides.length) {
      return { error: { status: 400, code: "INVALID_SLIDE", message: "Choose a valid slide." } };
    }
    party.slideIndex = slideIndex;
    party.expiresAt = clock() + ttlMs;
    scheduleSlideTimer(party);
    broadcast(party);
    return { party };
  }

  function togglePause(party, hostToken) {
    if (hostToken !== party.hostToken) return { error: { status: 403, code: "HOST_ONLY", message: "Only the host can pause the party." } };
    if (party.status !== "playing") return { error: { status: 400, code: "INVALID_SLIDE", message: "Party has not started yet." } };
    party.paused = !party.paused;
    party.expiresAt = clock() + ttlMs;
    scheduleSlideTimer(party);
    broadcast(party);
    return { party };
  }

  function vote(party, memberToken, slideId, targetUsername) {
    const member = party.members.find((m) => m.token === memberToken);
    if (!member) return { error: { status: 403, code: "INVALID_MEMBER", message: "Join the party before voting." } };
    if (party.status !== "playing") return { error: { status: 400, code: "INVALID_SLIDE", message: "Party has not started yet." } };
    const slide = party.slides.find((s) => s.id === slideId && s.type === "party-poll");
    if (!slide) return { error: { status: 400, code: "INVALID_SLIDE", message: "Poll not found." } };
    if (slide.revealed) return { error: { status: 400, code: "POLL_CLOSED", message: "Voting is closed for this poll." } };
    const target = party.members.find((m) => m.username.toLowerCase() === String(targetUsername ?? "").toLowerCase());
    if (!target) return { error: { status: 400, code: "INVALID_TARGET", message: "Choose a member in this party." } };
    slide.votes[member.id] = target.username;
    party.expiresAt = clock() + ttlMs;
    broadcast(party);
    return { party };
  }

  function reveal(party, hostToken, slideId) {
    if (hostToken !== party.hostToken) return { error: { status: 403, code: "HOST_ONLY", message: "Only the host can reveal the winner." } };
    if (party.status !== "playing") return { error: { status: 400, code: "INVALID_SLIDE", message: "Party has not started yet." } };
    const slide = party.slides.find((s) => s.id === slideId && s.type === "party-poll");
    if (!slide) return { error: { status: 400, code: "INVALID_SLIDE", message: "Poll not found." } };
    slide.revealed = true;
    party.expiresAt = clock() + ttlMs;
    scheduleSlideTimer(party);
    broadcast(party);
    return { party };
  }

  function restart(party, hostToken) {
    if (hostToken !== party.hostToken) return { error: { status: 403, code: "HOST_ONLY", message: "Only the host can restart the party." } };
    clearTimer(party);
    party.status = "lobby";
    party.slideIndex = 0;
    party.paused = false;
    party.phaseEndsAt = null;
    party.phaseDurationMs = null;
    party.slides = [];
    party.expiresAt = clock() + ttlMs;
    broadcast(party);
    return { party };
  }

  // Returns null when the party or the process has too many open streams.
  function subscribe(party, res) {
    let open = 0;
    for (const p of parties.values()) open += p.subscribers.size;
    if (party.subscribers.size >= maxStreamsPerParty || open >= maxStreams) return null;
    party.subscribers.add(res);
    return () => party.subscribers.delete(res);
  }

  return { get, canJoin, create, join, start, setSlide, togglePause, vote, reveal, restart, subscribe };
}
