import { afterEach, describe, expect, it } from "vitest";
import { validateParty } from "@wrap/contracts";
import { createApp } from "../src/app.js";
import { CACHE_LIMITS, GITHUB_LIMITS, THROTTLE_LIMITS } from "../src/config.js";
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
    expect(awards.get("m0").id).toBe("commit-titan");
    expect(awards.get("m1").id).toBe("unbreakable");
    expect(awards.get("m2").id).toBe("stargazer");

    const slides = buildPartySlides({ name: "Squad", year: 2026, members });
    expect(slides.map((s) => s.type)).toEqual([
      "party-intro",
      "party-rank",
      "party-poll",
      "party-rank",
      "party-poll",
      "party-peak-months",
      "party-poll",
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

  it("auto-advances slides, auto-reveals polls, and respects pause", async () => {
    const store = createPartyStore({
      timings: { introMs: 25, rankMs: 25, voteMs: 30, revealMs: 25, peakMonthsMs: 25, awardMs: 25 },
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
    store.setSlide(party, hostToken, 2);
    store.vote(party, alice.token, "poll-streak", "bob");
    store.vote(party, bob.token, "poll-streak", "alice");
    await new Promise((r) => setTimeout(r, 45));
    expect(party.slides[2].revealed).toBe(true);
    store.togglePause(party, hostToken);
    expect(party.paused).toBe(true);
    const pausedSlide = party.slideIndex;
    await new Promise((r) => setTimeout(r, 45));
    expect(party.slideIndex).toBe(pausedSlide);
    store.restart(party, hostToken);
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
      cache: CACHE_LIMITS,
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
