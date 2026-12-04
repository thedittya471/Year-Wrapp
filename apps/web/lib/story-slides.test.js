import { expect, it } from "vitest";
import { storySlides, wrapArchetypes } from "./story-slides.js";

const wrap = {
  year: 2026, asOf: "2026-12-01", route: "builder",
  scenes: [{ id: "opening", text: "Your year" }, { id: "ending", text: "Your recap" }],
};

it("combines overlapping entries in an older archetype response", () => {
  const midnight = { title: "Midnight Menace", proof: "You worked overnight." };
  expect(wrapArchetypes({ main: midnight, additional: [{ title: "The Steady Builder", proof: "Observed activity." }],
    bonus: { title: "Night Owl", proof: "Old night rule." }, tier: { title: "Gold Consistency", proof: "Active in 32 weeks." },
  })).toEqual([midnight, { title: "The Steady Builder", proof: "Gold Consistency. Active in 32 weeks." }]);
});

it("omits zero counts and keeps the fallback for a recap without milestones or rankings", () => {
  const slides = storySlides({ ...wrap, activity: {
    counts: { repo_created: 0, release_published: 0, pr_merged: 0 }, languageCount: 0,
  } });
  expect(slides.map(({ id }) => id)).toEqual(["opening", "ending"]);
});

it.each([
  [1, "Congrats on your first release this year!"],
  [2, "Your first observed release this year."],
])("shows the earliest observed release with the right title for %i release(s)", (count, text) => {
  const firstRelease = { date: "2026-02-01", repo: "me/example", title: "v1", url: "https://github.com/me/example/releases/tag/v1" };
  const slides = storySlides({ ...wrap, activity: { counts: { release_published: count }, firstRelease } });
  expect(slides[0]).toMatchObject({ id: "stats-first-release", text, action: { url: firstRelease.url } });
  expect(slides[0].facts).toEqual(count > 1 ? [[count, "Public releases observed this year"]] : undefined);
});
