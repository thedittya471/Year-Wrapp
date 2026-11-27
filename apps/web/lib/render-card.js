// One selected-card object (cardData) feeds both the on-page preview and the PNG export.
export const CARD_W = 1080;
export const CARD_H = 1920;
const SAFE = 96; // safe margin on every side
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The single object preview and export both read. null when the wrap has no such card. */
export function cardData(wrap, cardId = wrap.defaultCardId) {
  const card = wrap.cards.find((c) => c.id === cardId);
  if (!card) return null;
  return { year: wrap.year, handle: `@${wrap.username}`, title: card.title, proof: card.proof, label: wrap.coverage.label };
}

export const downloadName = (d) => `github-wrap-${d.year}-${d.handle.slice(1).replace(/[^\w.-]/g, "_")}.png`;

/** Greedy word wrap; a word wider than maxWidth is broken by character. */
export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  const push = () => { if (line) lines.push(line); line = ""; };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width <= maxWidth) { line = trial; continue; }
    push();
    if (ctx.measureText(word).width <= maxWidth) { line = word; continue; }
    for (const ch of word) { // very long token (a long repo name): break by character
      if (ctx.measureText(line + ch).width > maxWidth) push();
      line += ch;
    }
  }
  push();
  return lines;
}

/** Shrinks the font until the text fits maxLines; at the smallest size it ends with an ellipsis. */
export function fitText(ctx, text, { maxWidth, maxLines, sizes, weight = 400 }) {
  let lines = [];
  let size = sizes[sizes.length - 1];
  for (const s of sizes) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    lines = wrapText(ctx, text, maxWidth);
    size = s;
    if (lines.length <= maxLines) return { size, lines };
  }
  lines = lines.slice(0, maxLines);
  let last = lines[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  lines[maxLines - 1] = `${last}…`;
  return { size, lines };
}

/** Draws the card on `canvas` (sets it to 1080 x 1920). Waits for fonts before measuring. */
export async function renderCard(canvas, data, { fonts = globalThis.document?.fonts } = {}) {
  await fonts?.ready;
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  const maxWidth = CARD_W - SAFE * 2;

  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, "#0f1115");
  bg.addColorStop(1, "#14301f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = "#7ee787";
  ctx.fillRect(SAFE, SAFE, 120, 12);

  ctx.textBaseline = "top";
  let y = SAFE + 60;
  const block = (text, style, color, gap) => {
    const { size, lines } = fitText(ctx, text, { maxWidth, ...style });
    ctx.font = `${style.weight ?? 400} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    for (const line of lines) { ctx.fillText(line, SAFE, y); y += Math.round(size * 1.25); }
    y += gap;
  };
  block(`GITHUB WRAP ${data.year}`, { maxLines: 1, sizes: [44], weight: 700 }, "#7ee787", 40);
  block(data.handle, { maxLines: 2, sizes: [64, 52, 44, 36], weight: 600 }, "#f3f4f6", 360);
  block(data.title, { maxLines: 4, sizes: [150, 128, 104, 84, 68], weight: 800 }, "#ffffff", 60);
  block(data.proof, { maxLines: 8, sizes: [56, 48, 42, 36], weight: 400 }, "#d1d5db", 0);

  // public-activity label sits at the bottom, inside the safe area
  const label = fitText(ctx, data.label, { maxWidth, maxLines: 3, sizes: [36, 32, 28], weight: 400 });
  ctx.font = `400 ${label.size}px ${FONT}`;
  ctx.fillStyle = "#9ca3af";
  const top = CARD_H - SAFE - label.lines.length * Math.round(label.size * 1.25);
  label.lines.forEach((line, n) => ctx.fillText(line, SAFE, top + n * Math.round(label.size * 1.25)));
  return canvas;
}

/** Resolves a PNG blob, or rejects when the browser cannot produce one. */
export const canvasToBlob = (canvas) =>
  new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("export_failed"))), "image/png");
    } catch (e) {
      reject(e);
    }
  });
