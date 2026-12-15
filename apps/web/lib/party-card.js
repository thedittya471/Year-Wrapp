import { drawBrand } from "./brand.js";

export function renderAwardPoster({ partyName, year, slide, logo }, onBlob) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return onBlob(null);
  ctx.scale(2, 2);

  const ground = "#141416";
  const ink = "#ffffff";
  const muted = "#b3b3b3";
  const accent = slide.award.accent || "#d9f875";

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 540, 960);

  const grad = ctx.createRadialGradient(270, 170, 20, 270, 170, 320);
  grad.addColorStop(0, accent + "66");
  grad.addColorStop(0.6, accent + "22");
  grad.addColorStop(1, "rgba(20,20,22,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 540, 440);

  const write = (text, x, y, font, color = ink, maxWidth = 460) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
  };

  ctx.fillStyle = "#1f1f24";
  ctx.beginPath();
  ctx.roundRect(32, 80, 476, 230, 22);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  write(`${partyName.toUpperCase()} · ${year}`, 56, 126, "750 15px monospace", accent, 428);
  write(slide.award.title, 56, 192, "850 40px system-ui", ink, 428);
  write(slide.award.badge, 56, 240, "750 22px system-ui", accent, 428);
  write(`${slide.name} (@${slide.username})`, 56, 282, "600 18px system-ui", muted, 428);

  const words = slide.award.tagline.split(" ");
  let line = "";
  let y = 376;
  ctx.font = "600 22px system-ui";
  ctx.fillStyle = ink;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 460 && line) {
      ctx.fillText(line, 36, y);
      line = word;
      y += 32;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 36, y);

  slide.highlights.forEach((item, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = 36 + col * 240;
    const tileY = 480 + row * 124;
    ctx.fillStyle = "#1f1f24";
    ctx.beginPath();
    ctx.roundRect(x, tileY, 224, 106, 16);
    ctx.fill();
    write(item.label.toUpperCase(), x + 20, tileY + 36, "700 13px monospace", accent, 184);
    write(item.value, x + 20, tileY + 80, "850 32px system-ui", ink, 184);
  });

  if (slide.topLanguage) {
    write("TOP LANGUAGE", 36, 772, "700 14px monospace", accent, 460);
    write(slide.topLanguage, 36, 812, "800 30px system-ui", ink, 460);
  }

  write(`GITHUB WRAPPED PARTY · ${year}`, 36, 912, "750 14px monospace", accent, 340);
  drawBrand(ctx, logo);
  canvas.toBlob(onBlob, "image/png");
}
