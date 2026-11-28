import { expect, it } from "vitest";
import { cardTypes, cardPalettes, styleStory } from "./card-designs.js";

it("uses all ten component types before repeating and never repeats adjacent types", () => {
  expect(cardTypes).toHaveLength(10);
  const slides = Array.from({ length: 26 }, (_, index) => ({ id: String(index), chapter: "milestone" }));
  const story = styleStory(slides, "thedittya471", 2026);
  expect(new Set(story.slice(0, 10).map(({ type }) => type)).size).toBe(10);
  expect(new Set(story.slice(10, 20).map(({ type }) => type)).size).toBe(10);
  expect(story.slice(1).every(({ type, palette }, i) => type !== story[i].type && palette !== story[i].palette)).toBe(true);
});

it("keeps a user's designs stable and gives different users different combinations", () => {
  const slides = ["opening", "activity", "languages", "milestone", "ending"].map((chapter) => ({ id: chapter, chapter }));
  const story = styleStory(slides, "thedittya471", 2026);
  expect(styleStory(slides, "THEDITTYA471", 2026)).toEqual(story);
  const other = styleStory(slides, "meera-builds", 2026);
  expect(story.some(({ type }, i) => other[i].type !== type)).toBe(true);
  expect(story.some(({ palette }, i) => other[i].palette !== palette)).toBe(true);
});

it("keeps normal text and accents readable against each palette's background", () => {
  const luminance = (hex) => hex.slice(1).match(/../g).reduce((sum, channel, i) => {
    const rgb = Number.parseInt(channel, 16) / 255;
    return sum + (rgb <= .04045 ? rgb / 12.92 : ((rgb + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
  }, 0);
  for (const [ground, ink, pop] of Object.values(cardPalettes)) {
    for (const foreground of [ink, pop]) {
      const [a, b] = [luminance(ground), luminance(foreground)].sort((x, y) => y - x);
      expect((a + .05) / (b + .05)).toBeGreaterThanOrEqual(4.5);
    }
  }
});
