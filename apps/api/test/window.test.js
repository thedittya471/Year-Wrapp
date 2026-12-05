import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { beforeAccount, computeWindow, inWindow, parseLookup, parseReleasedYears } from "../src/wrap/window.js";
import { validateError } from "@wrap/contracts";

const at = (s) => new Date(s);
const q = (query, years = [2026]) => parseLookup(query, years);

describe("parseLookup", () => {
  it("normalizes whitespace, @, and case", () => {
    expect(q({ username: "  @Meera-Builds " }).value).toEqual({ username: "meera-builds", year: 2026 });
  });
  it("rejects bad usernames with field username", () => {
    for (const username of [undefined, "", "   ", "@", "a b", "-ab", "ab-", "a--b", "a".repeat(40), ["a", "b"], { x: "y" }, "@@a"]) {
      const r = q({ username });
      expect(r.error?.code, JSON.stringify(username)).toBe("INVALID_USERNAME");
      expect(r.error.field).toBe("username");
    }
  });
  it("rejects bad years with field year", () => {
    for (const year of ["", "abc", "20.5", "2026.0", "-2026", "26", ["2026", "2026"], { a: "1" }]) {
      expect(q({ username: "a", year }).error?.code, JSON.stringify(year)).toBe("INVALID_YEAR");
    }
  });
  it("defaults to the latest released year; unreleased explicit year is YEAR_UNAVAILABLE", () => {
    expect(q({ username: "a" }, [2025, 2026]).value.year).toBe(2026);
    expect(q({ username: "a", year: "2025" }, [2025, 2026]).value.year).toBe(2025);
    expect(q({ username: "a", year: "2027" }).error.code).toBe("YEAR_UNAVAILABLE");
    expect(q({ username: "a", year: "1999" }).error.code).toBe("YEAR_UNAVAILABLE");
  });
  it("errors match the public error contract", () => {
    expect(validateError({ error: q({ username: "" }).error }).ok).toBe(true);
    expect(validateError({ error: q({ username: "a", year: "2027" }).error }).ok).toBe(true);
  });
});

describe("parseReleasedYears", () => {
  it("accepts, sorts, and dedupes", () => expect(parseReleasedYears("2026, 2025,2026", at("2026-11-01"))).toEqual([2025, 2026]));
  it("rejects empty, malformed, and future lists", () => {
    for (const raw of ["", " ", "2026,", "abc", "26", "2027"]) expect(() => parseReleasedYears(raw, at("2026-11-01"))).toThrow();
  });
});

describe("computeWindow", () => {
  it("completed year ends at December 1, so it covers January 1 through November 30", () => {
    expect(computeWindow(2025, at("2026-11-28T15:00:00Z"))).toEqual({
      start: "2025-01-01T00:00:00.000Z", end: "2025-12-01T00:00:00.000Z", current: false, empty: false });
  });
  it("current year ends at the start of today UTC", () => {
    const w = computeWindow(2026, at("2026-11-28T23:59:59Z"));
    expect(w).toMatchObject({ end: "2026-11-28T00:00:00.000Z", current: true, empty: false });
  });
  it("November 30 excludes today; from December 1 the edition is final through November 30", () => {
    expect(computeWindow(2026, at("2026-11-30T10:00:00Z"))).toMatchObject({ end: "2026-11-30T00:00:00.000Z", current: true });
    expect(computeWindow(2026, at("2026-12-01T00:00:00Z"))).toMatchObject({ end: "2026-12-01T00:00:00.000Z", current: false });
    expect(computeWindow(2026, at("2026-12-31T10:00:00Z"))).toMatchObject({ end: "2026-12-01T00:00:00.000Z", current: false });
  });
  it("January 1 of the current year is an explicit empty window", () => {
    const w = computeWindow(2026, at("2026-01-01T09:00:00Z"));
    expect(w).toMatchObject({ start: w.end, empty: true, current: true });
    expect(inWindow(w, "2026-01-01T00:00:00.000Z")).toBe(false);
  });
  it("includes leap day and excludes the upper bound", () => {
    const w = computeWindow(2028, at("2029-03-01T00:00:00Z"));
    expect(inWindow(w, "2028-02-29T12:00:00.000Z")).toBe(true);
    expect(inWindow(w, "2028-01-01T00:00:00.000Z")).toBe(true);
    expect(inWindow(w, "2028-11-30T23:59:59.999Z")).toBe(true);
    expect(inWindow(w, "2028-12-01T00:00:00.000Z")).toBe(false);
    expect(inWindow(w, "2028-12-31T23:59:59.999Z")).toBe(false);
    const cur = computeWindow(2026, at("2026-11-28T15:00:00Z"));
    expect(inWindow(cur, "2026-11-28T00:00:00.000Z")).toBe(false);
    expect(inWindow(cur, "2026-11-27T23:59:59.999Z")).toBe(true);
  });
  it("beforeAccount: account created after the window ends", () => {
    const w = computeWindow(2025, at("2026-11-28T00:00:00Z"));
    expect(beforeAccount(w, "2026-02-01T00:00:00Z")).toBe(true);
    expect(beforeAccount(w, "2025-07-01T00:00:00Z")).toBe(false); // created midyear: normal wrap
    expect(beforeAccount(w, "2026-01-01T00:00:00.000Z")).toBe(true);
  });
});

describe("route", () => {
  const run = async (clock, releasedYears, search) => {
    const calls = [];
    const config = { releasedYears, throttle: { perIpPerMinute: 100, globalPerMinute: 100 } };
    const app = createApp({ config, clock: () => at(clock), getWrap: async (a) => (calls.push(a), { ok: true }) });
    const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/wrap${search}`);
    await new Promise((r) => server.close(r));
    return { status: res.status, body: await res.json(), calls };
  };

  it("invalid syntax gets a field-specific 400 and no lookup", async () => {
    for (const [search, field] of [["", "username"], ["?username=a&username=b", "username"], ["?username=a&year=2026&year=2026", "year"], ["?username=a&year=x", "year"]]) {
      const r = await run("2026-11-28T00:00:00Z", [2026], search);
      expect(r.status).toBe(400);
      expect(r.body.error.field).toBe(field);
      expect(r.calls).toHaveLength(0);
    }
  });
  it("January 2027 with only 2026 released: default is 2026, explicit 2027 makes zero calls", async () => {
    const def = await run("2027-01-15T10:00:00Z", [2026], "?username=meera");
    expect(def.calls[0].year).toBe(2026);
    expect(def.calls[0].window.end).toBe("2026-12-01T00:00:00.000Z");
    const bad = await run("2027-01-15T10:00:00Z", [2026], "?username=meera&year=2027");
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("YEAR_UNAVAILABLE");
    expect(bad.calls).toHaveLength(0);
  });
  it("November 2027 with 2027 added: default becomes 2027 and 2026 still works", async () => {
    const years = [2026, 2027];
    expect((await run("2027-11-10T10:00:00Z", years, "?username=meera")).calls[0].year).toBe(2027);
    expect((await run("2027-11-10T10:00:00Z", years, "?username=meera&year=2026")).calls[0].year).toBe(2026);
  });
});
