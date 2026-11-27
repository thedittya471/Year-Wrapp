import { describe, expect, it } from "vitest";
import builder from "@wrap/contracts/fixtures/builder.json";
import quiet from "@wrap/contracts/fixtures/quiet.json";
import { canvasToBlob, cardData, CARD_H, CARD_W, downloadName, fitText, renderCard, wrapText } from "./render-card.js";

// A fake 2D context: every character is 10px wide at any size, and fillText calls are recorded.
function fakeCanvas() {
  const calls = [];
  const ctx = {
    font: "", fillStyle: "", textBaseline: "",
    measureText: (t) => ({ width: t.length * 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    fillText: (text, x, y) => calls.push({ text, x, y, font: ctx.font }),
  };
  return { calls, width: 0, height: 0, getContext: () => ctx, toBlob: (cb) => cb(new Blob(["png"])) };
}
const drawn = (c) => c.calls.map((x) => x.text);

describe("cardData", () => {
  it("uses the server default and resolves an alternate by id", () => {
    expect(cardData(builder)).toMatchObject({ title: "Wait, I Made That?", handle: "@meera-builds", year: 2026 });
    expect(cardData(builder, "c2")).toMatchObject({ title: "Made the Credits", proof: "Docs PR merged on October 11." });
  });
  it("is null for a wrap with no cards", () => expect(cardData(quiet)).toBeNull());
  it("builds a safe file name", () => expect(downloadName({ year: 2026, handle: "@a/b c" })).toBe("github-wrap-2026-a_b_c.png"));
});

describe("text layout", () => {
  const ctx = fakeCanvas().getContext();
  it("wraps within the width and breaks an overlong token", () => {
    expect(wrapText(ctx, "aaa bbb ccc", 70)).toEqual(["aaa bbb", "ccc"]);
    const lines = wrapText(ctx, "x".repeat(25), 100);
    expect(lines.every((l) => l.length <= 10)).toBe(true);
    expect(lines.join("")).toBe("x".repeat(25));
  });
  it("shrinks to fit, then ends with an ellipsis", () => {
    const r = fitText(ctx, "word ".repeat(30), { maxWidth: 200, maxLines: 2, sizes: [40, 30] });
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1].endsWith("…")).toBe(true);
    expect(fitText(ctx, "short", { maxWidth: 200, maxLines: 2, sizes: [40, 30] })).toEqual({ size: 40, lines: ["short"] });
  });
});

describe("renderCard", () => {
  const draw = async (data) => { const c = fakeCanvas(); await renderCard(c, data, { fonts: { ready: Promise.resolve() } }); return c; };

  it("sets exactly 1080 x 1920 and draws year, handle, title, proof and label", async () => {
    const c = await draw(cardData(builder, "c2"));
    expect([c.width, c.height]).toEqual([CARD_W, CARD_H]);
    expect([c.width, c.height]).toEqual([1080, 1920]);
    const text = drawn(c).join(" ");
    for (const part of ["GITHUB WRAP 2026", "@meera-builds", "Made the Credits", "Docs PR merged on October 11.", "Public activity through"]) expect(text).toContain(part);
  });

  it("preview and export read the same selected-card object", async () => {
    const data = cardData(builder, "c1");
    const c = await draw(data);
    const text = drawn(c).join(" ");
    expect(text).toContain(data.title);
    expect(text).toContain(data.proof.split(" ")[0]);
    expect(text).not.toContain("Made the Credits"); // the other card is not drawn
  });

  it("long handle and long repo name stay inside the safe area", async () => {
    const data = { ...cardData(builder), handle: `@${"h".repeat(60)}`, proof: `Changes to meera-builds/${"campus-navigation-".repeat(6)} on July 12 and August 20.` };
    const c = await draw(data);
    for (const call of c.calls) {
      expect(call.x).toBe(96);
      expect(call.text.length * 10).toBeLessThanOrEqual(1080 - 96 * 2);
      expect(call.y).toBeGreaterThanOrEqual(96);
      expect(call.y).toBeLessThan(CARD_H - 96);
    }
  });

  it("waits for fonts before drawing", async () => {
    let release;
    const ready = new Promise((r) => { release = r; });
    const c = fakeCanvas();
    const p = renderCard(c, cardData(builder), { fonts: { ready } });
    await Promise.resolve();
    expect(c.calls).toHaveLength(0);
    release();
    await p;
    expect(c.calls.length).toBeGreaterThan(0);
  });
});

describe("canvasToBlob", () => {
  it("fails when the browser gives no blob, and a retry can succeed", async () => {
    let n = 0;
    const canvas = { toBlob: (cb) => cb(n++ === 0 ? null : new Blob(["png"])) };
    await expect(canvasToBlob(canvas)).rejects.toThrow("export_failed");
    expect(await canvasToBlob(canvas)).toBeInstanceOf(Blob);
  });
  it("rejects when toBlob throws", async () => {
    await expect(canvasToBlob({ toBlob() { throw new Error("tainted"); } })).rejects.toThrow("tainted");
  });
});
