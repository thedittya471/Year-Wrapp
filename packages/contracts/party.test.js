import { describe, expect, it } from "vitest";
import { validateError, validateParty } from "./wrap.js";

const member = (id, username, isHost = false) => ({
  id,
  username,
  name: username,
  avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
  isHost,
});

describe("validateParty", () => {
  it("accepts valid lobby and playing parties", () => {
    const lobby = {
      code: "ABC234",
      name: "Friday Deploys",
      year: 2026,
      status: "lobby",
      slideIndex: 0,
      hostMemberId: "m1",
      maxMembers: 16,
      members: [member("m1", "meera", true)],
      slides: [],
    };
    expect(validateParty(lobby)).toEqual({ ok: true, errors: [] });

    const playing = {
      ...lobby,
      status: "playing",
      slides: [{ id: "party-intro", type: "party-intro", title: "Friday Deploys" }],
    };
    expect(validateParty(playing)).toEqual({ ok: true, errors: [] });
  });

  it("rejects missing host, out-of-range slideIndex, and unknown status", () => {
    const bad = {
      code: "ABC234",
      name: "Test",
      year: 2026,
      status: "playing",
      slideIndex: 3,
      hostMemberId: "missing",
      maxMembers: 16,
      members: [member("m1", "meera", true)],
      slides: [{ id: "party-intro", type: "party-intro", title: "Test" }],
    };
    const res = validateParty(bad);
    expect(res.ok).toBe(false);
    expect(res.errors).toContain("hostMemberId must match a member");
    expect(res.errors).toContain("slideIndex out of range");
  });

  it("accepts party error codes and fields", () => {
    expect(validateError({ error: { code: "PARTY_NOT_FOUND", field: "code", message: "Missing" } }).ok).toBe(true);
    expect(validateError({ error: { code: "HOST_ONLY", message: "Host only" } }).ok).toBe(true);
  });
});
