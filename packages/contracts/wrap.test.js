import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateError, validateWrap } from "./wrap.js";

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const wrap = (name = "builder") => load(name);
const bad = (mutate, name) => {
  const w = wrap(name);
  mutate(w);
  return validateWrap(w);
};

describe("fixtures", () => {
  for (const name of ["builder", "quiet", "partial"]) {
    it(`${name} is a valid wrap`, () => expect(validateWrap(load(name))).toEqual({ ok: true, errors: [] }));
  }
  it("error is a valid error", () => expect(validateError(load("error")).ok).toBe(true));
  it("no credentials, emails, or raw GraphQL in any fixture", () => {
    for (const name of ["builder", "quiet", "partial", "error"]) {
      const text = JSON.stringify(load(name));
      expect(text).not.toMatch(/ghp_|github_pat_|token|password|"email"|\w@\w+\.\w+|"data":|"errors":/i);
    }
  });
});

describe("validateWrap rejects", () => {
  it("missing required fields", () => {
    for (const key of ["username", "year", "releasedYears", "asOf", "coverage", "route", "scenes", "cards", "defaultCardId", "receipts"]) {
      expect(bad((w) => delete w[key]).ok, key).toBe(false);
    }
  });
  it("invalid dates", () => {
    expect(bad((w) => (w.asOf = "2026-02-30")).ok).toBe(false);
    expect(bad((w) => (w.asOf = "Nov 27")).ok).toBe(false);
    expect(bad((w) => (w.receipts[0].date = "2026-13-01")).ok).toBe(false);
  });
  it("duplicate ids", () => {
    expect(bad((w) => (w.scenes[1].id = "s1")).ok).toBe(false);
    expect(bad((w) => (w.cards[1].id = "c1")).ok).toBe(false);
    expect(bad((w) => (w.receipts[1].id = "r1")).ok).toBe(false);
  });
  it("dangling receipt references", () => {
    expect(bad((w) => w.scenes[0].receiptIds.push("nope")).ok).toBe(false);
    expect(bad((w) => w.cards[0].receiptIds.push("nope")).ok).toBe(false);
  });
  it("a default card that is missing or set with no cards", () => {
    expect(bad((w) => (w.defaultCardId = "c9")).ok).toBe(false);
    expect(bad((w) => (w.defaultCardId = null)).ok).toBe(false);
    expect(bad((w) => (w.defaultCardId = "c1"), "quiet").ok).toBe(false);
  });
  it("a year that is not released, or a non-https receipt link", () => {
    expect(bad((w) => (w.year = 2030)).ok).toBe(false);
    expect(bad((w) => (w.receipts[0].url = "javascript:alert(1)")).ok).toBe(false);
  });
  it("an error payload", () => expect(validateWrap(load("error")).ok).toBe(false));
  it("more than five total archetypes or a malformed one", () => {
    const badge = { title: "Example badge", proof: "Observed activity." };
    expect(bad((w) => { w.archetypes = { main: badge, additional: Array(4).fill(badge) }; }).ok).toBe(true);
    expect(bad((w) => { w.archetypes = { main: badge, additional: Array(5).fill(badge) }; }).errors).toContain("invalid archetypes");
    expect(bad((w) => { w.archetypes = { main: badge, bonus: badge, tier: badge, additional: [badge, badge] }; }).ok).toBe(true);
    expect(bad((w) => { w.archetypes = { additional: [{ title: badge.title }] }; }).errors).toContain("invalid archetypes");
  });
});

describe("validateWrap accepts", () => {
  it("accepts optional cadence consistent with the active day count", () => {
    const add = (w, busiestMonth) => {
      w.activity = { activeDays: 5, repositories: 1, counts: {}, cadence: { longestStreak: 4, busiestMonth, busiestMonthDays: 3 } };
    };
    expect(bad((w) => add(w, 2)).ok).toBe(true);
    expect(bad((w) => add(w, 13)).errors).toContain("invalid activity cadence");
    expect(bad((w) => {
      add(w, 2);
      w.activity.cadence.monthlyActiveDays = [2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }).ok).toBe(true);
    expect(bad((w) => {
      add(w, 2);
      w.activity.cadence.monthlyActiveDays = [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }).errors).toContain("invalid activity cadence");
  });
  it("a quiet wrap with no cards", () => expect(validateWrap(load("quiet")).ok).toBe(true));
  it("extra fields", () => {
    expect(bad((w) => ((w.newField = 1), (w.scenes[0].extra = "x"), (w.coverage.more = true))).ok).toBe(true);
  });
});

describe("forward compatibility", () => {
  it("accepts a route or visual kind it has not seen before, but not an empty one", () => {
    expect(bad((w) => { w.route = "streak"; w.scenes[0].visual = "hologram"; }).ok).toBe(true);
    expect(bad((w) => (w.scenes[0].visual = "")).ok).toBe(false);
    expect(bad((w) => delete w.route).ok).toBe(false);
  });
});

describe("validateError", () => {
  it("rejects a wrap, unknown codes, and bad retry or field", () => {
    expect(validateError(load("builder")).ok).toBe(false);
    expect(validateError({ error: { code: "NOPE", message: "x" } }).ok).toBe(false);
    expect(validateError({ error: { code: "RATE_LIMITED", message: "x", retryAt: "soon" } }).ok).toBe(false);
    expect(validateError({ error: { code: "INVALID_YEAR", message: "x", field: "other" } }).ok).toBe(false);
  });
  it("accepts field, extra fields, and no retry time", () => {
    expect(validateError({ error: { code: "YEAR_UNAVAILABLE", message: "x", field: "year", extra: 1 } }).ok).toBe(true);
    expect(validateError({ error: { code: "YEAR_BEFORE_ACCOUNT", message: "x", field: "year" } }).ok).toBe(true);
  });
});
