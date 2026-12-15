import { describe, expect, it } from "vitest";
import { createParty, joinParty, voteParty } from "./party-api.js";

const validParty = {
  code: "WRAP42",
  name: "Test Party",
  year: 2026,
  status: "lobby",
  slideIndex: 0,
  hostMemberId: "m1",
  maxMembers: 16,
  members: [{ id: "m1", username: "meera", name: "Meera", avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4", isHost: true }],
  slides: [],
};

describe("party-api", () => {
  it("creates and validates a party", async () => {
    const res = await createParty({
      username: "meera",
      fetch: async () => new Response(JSON.stringify({ party: validParty, memberId: "m1", memberToken: "t1", hostToken: "h1" }), { status: 201 }),
    });
    expect(res.ok).toBe(true);
    expect(res.data.party.code).toBe("WRAP42");
  });

  it("sends the local time zone, so a party reads the same stored wrap as the solo lookup", async () => {
    const sent = [];
    const fetch = async (url, { body }) => { sent.push(JSON.parse(body).tz); return new Response(JSON.stringify({ party: validParty }), { status: 201 }); };
    await createParty({ username: "meera", fetch });
    await joinParty({ code: "WRAP42", username: "bob", fetch });
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(sent).toEqual([zone, zone]);
  });

  it("maps API errors and offline failures cleanly", async () => {
    const apiErr = await joinParty({
      code: "NOPE",
      username: "bob",
      fetch: async () => new Response(JSON.stringify({ error: { code: "PARTY_NOT_FOUND", message: "Missing" } }), { status: 404 }),
    });
    expect(apiErr).toEqual({ ok: false, error: { kind: "api", status: 404, code: "PARTY_NOT_FOUND", message: "Missing" } });

    const offline = await voteParty({
      code: "WRAP42",
      memberToken: "t1",
      slideId: "poll-commits",
      targetUsername: "meera",
      fetch: async () => { throw new Error("down"); },
    });
    expect(offline.ok).toBe(false);
    expect(offline.error.kind).toBe("offline");

    const aborted = await createParty({
      username: "meera",
      fetch: async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); },
    });
    expect(aborted).toEqual({ ok: false, aborted: true });
  });
});
