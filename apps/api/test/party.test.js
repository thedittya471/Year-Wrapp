import { afterEach, describe, expect, it } from "vitest";
import { validateParty } from "@wrap/contracts";
import { createApp } from "../src/app.js";
import { GITHUB_LIMITS, STORE_LIMITS, THROTTLE_LIMITS } from "../src/config.js";
import { createPartyStore } from "../src/party/store.js";
import { assignPartyAwards, buildPartySlides, extractMemberStats } from "../src/party/slides.js";

function makeWrap(username, over = {}) {
  return {
    username,
    year: 2026,
    releasedYears: [2026],
    asOf: "2026-11-27",
    coverage: { state: "complete", label: "Public" },
    route: "recap",
    summary: {
      name: over.name ?? username,
      avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
      contributions: 100,
      commits: 80,
      activeDays: 30,
      streak: 5,
      streakStart: "2026-09-01",
      streakEnd: "2026-09-05",
      months: [0, 0, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0],
      weekdays: [10, 20, 20, 20, 15, 10, 5],
      calendarSource: "public",
      stars: 10,
      languages: [{ name: "TypeScript", percent: 70 }, { name: "Python", percent: 30 }],
      otherPercent: 0,
      previousCalendar: null,
      ...over,
    },
    scenes: [{ id: "intro", visual: "calendar", text: "2026", receiptIds: [] }],
    cards: [],
    receipts: [],
    defaultCardId: null,
  };
}

describe("party slides & awards", () => {
  it("assigns distinct awards and hides poll rankings until revealed", () => {
    const wraps = [
      makeWrap("alice", { commits: 250, contributions: 300, streak: 6, stars: 5, activeDays: 60 }),
      makeWrap("bob", { commits: 90, contributions: 100, streak: 22, stars: 8, activeDays: 40 }),
      makeWrap("cara", { commits: 50, contributions: 60, streak: 3, stars: 120, activeDays: 20 }),
    ];
    const members = wraps.map((w, i) => ({
      id: `m${i}`,
      username: w.username,
      name: w.summary.name,
      avatarUrl: w.summary.avatarUrl,
      isHost: i === 0,
      stats: extractMemberStats(w),
    }));
    const awards = assignPartyAwards(members);
    const titles = [...awards.values()].map((a) => a.title);
    expect(new Set(titles).size).toBe(3);
    expect(awards.get("m0")).toMatchObject({ id: "contribution-titan", badge: "300 contributions" });
    expect(awards.get("m1").id).toBe("unbreakable");
    expect(awards.get("m2").id).toBe("stargazer");

    const slides = buildPartySlides({ name: "Squad", year: 2026, members });
    // The same number as the solo wrap, never the smaller commits-only count.
    expect(slides.find((s) => s.id === "award-alice").highlights[0]).toEqual({ label: "Contributions", value: "300" });
    expect(slides.map((s) => s.id).slice(0, 8)).toEqual([
      "party-intro", "party-welcome", "rank-contributions", "poll-streak", "rank-streak",
      "poll-peak-month", "rank-peak-month", "rank-stars",
    ]);
    expect(slides.map((s) => s.type)).toEqual([
      "party-intro",
      "party-intro",
      "party-rank",
      "party-poll",
      "party-rank",
      "party-poll",
      "party-rank",
      "party-rank",
      "party-award",
      "party-award",
      "party-award",
      "party-finale",
    ]);
    const streakPoll = slides.find((s) => s.id === "poll-streak");
    expect(streakPoll.winners).toEqual(["bob"]);
    const awardSlides = slides.filter((s) => s.type === "party-award");
    expect(awardSlides.map((s) => s.username)).toEqual(["alice", "bob", "cara"]);
  });

  it("adds a runner-up poll for the busiest month only when more than 3 people are in the party", () => {
    const member = (username, peak, i) => ({ id: `m${i}`, username, name: username, avatarUrl: "a", isHost: i === 0,
      stats: extractMemberStats(makeWrap(username, { months: [peak, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })) });
    const three = [member("a", 50, 0), member("b", 40, 1), member("c", 30, 2)];
    expect(buildPartySlides({ name: "S", year: 2026, members: three }).some((s) => s.id === "poll-peak-month-2")).toBe(false);
    const four = [...three, member("d", 50, 3)];
    const slides = buildPartySlides({ name: "S", year: 2026, members: four });
    const ids = slides.map((s) => s.id);
    expect(ids.indexOf("poll-peak-month-2")).toBe(ids.indexOf("poll-peak-month") + 1);
    expect(slides.find((s) => s.id === "poll-peak-month").winners).toEqual(["a", "d"]);
    const runnerUp = slides.find((s) => s.id === "poll-peak-month-2");
    expect(runnerUp).toMatchObject({ place: 2, winners: ["b"] });
    expect(slides.find((s) => s.id === "rank-contributions").rows[0].months).toHaveLength(12);
  });

  it("reading a party moves an overdue phase on even if its timer never fired", () => {
    let now = Date.parse("2026-11-28T12:00:00Z");
    const store = createPartyStore({ clock: () => now, timings: { introMs: 60_000, rankMs: 60_000, voteMs: 60_000, revealMs: 60_000, awardMs: 60_000 } });
    const { party, hostToken } = store.create({ partyName: "Slow", year: 2026, wrap: makeWrap("alice") });
    store.start(party, hostToken);
    now += 61_000;
    expect(store.get(party.code).slideIndex).toBe(1);
    store.setSlide(party, hostToken, 3); // streak poll, nobody votes
    now += 61_000;
    expect(store.get(party.code).slides[3].revealed).toBe(true);
    now += 61_000;
    expect(store.get(party.code).slideIndex).toBe(4);
  });

  it("refuses new parties and streams when full instead of evicting live ones", () => {
    const store = createPartyStore({ max: 1, maxStreamsPerParty: 1 });
    const first = store.create({ partyName: "One", year: 2026, wrap: makeWrap("alice", { commits: 1, streak: 1 }) });
    expect(store.create({ partyName: "Two", year: 2026, wrap: makeWrap("bob", { commits: 1, streak: 1 }) })).toBeNull();
    expect(store.get(first.party.code)).toBe(first.party);
    expect(store.subscribe(first.party, { write() {} })).toBeTypeOf("function");
    expect(store.subscribe(first.party, { write() {} })).toBeNull();
  });

  it("auto-advances slides, auto-reveals polls, and respects pause", async () => {
    const store = createPartyStore({
      timings: { introMs: 25, rankMs: 25, voteMs: 30, revealMs: 25, awardMs: 25 },
    });
    const { party, hostToken, member: alice } = store.create({
      partyName: "Fast Reel",
      year: 2026,
      wrap: makeWrap("alice", { commits: 120, streak: 4 }),
    });
    const { member: bob } = store.join(party, makeWrap("bob", { commits: 90, streak: 14 }));
    store.start(party, hostToken);
    expect(party.slideIndex).toBe(0);
    await new Promise((r) => setTimeout(r, 70));
    expect(party.slideIndex).toBeGreaterThanOrEqual(2);
    store.setSlide(party, hostToken, 3);
    store.vote(party, alice.token, "poll-streak", "bob");
    store.vote(party, bob.token, "poll-streak", "alice");
    await new Promise((r) => setTimeout(r, 45));
    expect(party.slides[3].revealed).toBe(true);
    store.togglePause(party, hostToken);
    expect(party.paused).toBe(true);
    const pausedSlide = party.slideIndex;
    await new Promise((r) => setTimeout(r, 45));
    expect(party.slideIndex).toBe(pausedSlide);
    expect(store.canJoin(party, "alice").error.code).toBe("PARTY_ALREADY_STARTED");
    store.restart(party, hostToken);
    expect(store.canJoin(party, "alice").error.code).toBe("ALREADY_JOINED");
    expect(store.canJoin(party, "cara").ok).toBe(true);
  });
});

const servers = [];
afterEach(async () => {
  while (servers.length) await new Promise((r) => servers.pop().close(r));
});

async function startPartyServer() {
  const users = new Map([
    ["alice", makeWrap("alice", { commits: 210, contributions: 240, streak: 5, stars: 12 })],
    ["bob", makeWrap("bob", { commits: 80, contributions: 95, streak: 19, stars: 40 })],
  ]);
  const app = createApp({
    config: {
      frontendOrigins: ["https://wrap.example"],
      githubToken: "t",
      releasedYears: [2026],
      github: GITHUB_LIMITS,
      store: STORE_LIMITS,
      throttle: { ...THROTTLE_LIMITS, perIpPerMinute: 1000, globalPerMinute: 1000 },
    },
    clock: () => new Date("2026-11-28T12:00:00Z"),
    getWrap: async ({ username }) => {
      const wrap = users.get(username);
      return wrap
        ? { status: 200, body: wrap }
        : { status: 404, body: { error: { code: "USER_NOT_FOUND", field: "username", message: "Missing" } } };
    },
  });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body) => {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { base, post };
}

describe("party HTTP + SSE lifecycle", () => {
  it("supports create, join, SSE broadcast, host start, voting, reveal, and host-only guards", async () => {
    const { base, post } = await startPartyServer();
    const created = await post("/api/parties", { username: "alice", partyName: "Late Night" });
    expect(created.status).toBe(201);
    const { code } = created.body.party;
    const { hostToken, memberToken: aliceToken } = created.body;
    expect(validateParty(created.body.party)).toEqual({ ok: true, errors: [] });

    const sseCtrl = new AbortController();
    const sseRes = await fetch(`${base}/api/parties/${code}/events`, { signal: sseCtrl.signal });
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    const reader = sseRes.body.getReader();
    const firstChunk = new TextDecoder().decode((await reader.read()).value);
    expect(firstChunk).toContain(`"code":"${code}"`);

    const joined = await post(`/api/parties/${code}/join`, { username: "bob" });
    expect(joined.status).toBe(200);
    expect(joined.body.party.members).toHaveLength(2);
    const { memberToken: bobToken } = joined.body;

    const secondChunk = new TextDecoder().decode((await reader.read()).value);
    expect(secondChunk).toContain(`"username":"bob"`);
    sseCtrl.abort();

    const forbiddenStart = await post(`/api/parties/${code}/start`, { hostToken: "wrong" });
    expect(forbiddenStart.status).toBe(403);
    expect(forbiddenStart.body.error.code).toBe("HOST_ONLY");

    const started = await post(`/api/parties/${code}/start`, { hostToken });
    expect(started.status).toBe(200);
    expect(started.body.party.status).toBe("playing");
    const poll = started.body.party.slides.find((s) => s.id === "poll-streak");
    expect(poll.winners).toBeUndefined();

    await post(`/api/parties/${code}/vote`, { memberToken: aliceToken, slideId: "poll-streak", targetUsername: "bob" });
    const voted = await post(`/api/parties/${code}/vote`, { memberToken: bobToken, slideId: "poll-streak", targetUsername: "alice" });
    expect(Object.keys(voted.body.party.slides.find((s) => s.id === "poll-streak").votes)).toHaveLength(2);

    const revealed = await post(`/api/parties/${code}/reveal`, { hostToken, slideId: "poll-streak" });
    const revealedPoll = revealed.body.party.slides.find((s) => s.id === "poll-streak");
    expect(revealedPoll.revealed).toBe(true);
    expect(revealedPoll.winners).toEqual(["bob"]);
    expect(revealedPoll.rightVoters).toEqual(["alice"]);
    expect(revealedPoll.wrongVoters).toEqual(["bob"]);

    const moved = await post(`/api/parties/${code}/slide`, { hostToken, slideIndex: 1 });
    expect(moved.body.party.slideIndex).toBe(1);
    expect(validateParty(moved.body.party)).toEqual({ ok: true, errors: [] });
  });
});
