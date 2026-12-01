"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./StoryPlayer.module.css";

const TITLES = {
  "wait-i-made-that": "The Repeat Builder",
  "side-quest-had-lore": "The Side Quest Specialist",
  "repo-on-standby": "The First Save",
  "made-the-credits": "Made the Credits",
  "pov-you-hit-send": "The PR Debut",
  "second-pair-of-eyes": "The Second Pair of Eyes",
  "episode-zero": "Episode Zero",
  "last-save-found": "The Unfinished Chapter",
  "quiet-window": "The Story So Far",
};

function renderPoster({ username, year, asOf, title, facts, note, demo, colors }, onBlob) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return onBlob(null);
  const [ground, , , flare] = colors;
  const ink = "#25231c";
  const muted = "#595246";
  ctx.scale(2, 2);

  const backdrop = ctx.createLinearGradient(0, 0, 540, 960);
  backdrop.addColorStop(0, ground);
  backdrop.addColorStop(1, flare);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 540, 960);

  const paper = ctx.createLinearGradient(0, 40, 500, 910);
  paper.addColorStop(0, "#fffcf1");
  paper.addColorStop(1, "#f0e8d5");
  ctx.save();
  ctx.shadowColor = "#1d151c68";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 13;
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.moveTo(36, 50);
  for (let x = 45; x <= 504; x += 9) ctx.lineTo(x, ((x - 36) / 9) % 2 ? 41 : 50);
  ctx.lineTo(504, 910);
  for (let x = 495; x >= 36; x -= 9) ctx.lineTo(x, ((504 - x) / 9) % 2 ? 919 : 910);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const write = (text, x, y, font, color = ink, width = 396) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  };
  const rule = (y) => {
    ctx.save();
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(72, y);
    ctx.lineTo(468, y);
    ctx.stroke();
    ctx.restore();
  };

  write("GitHub Wrap", 72, 111, "800 34px system-ui");
  ctx.textAlign = "right";
  write(String(year), 468, 111, "700 28px monospace", muted, 80);
  ctx.textAlign = "left";
  write(`@${username}`, 72, 153, "600 23px monospace", muted);
  rule(181);

  const titleFont = "850 55px system-ui";
  ctx.font = titleFont;
  let line = "";
  let y = 260;
  for (const word of title.split(" ")) {
    const candidate = [line, word].filter(Boolean).join(" ");
    if (line && ctx.measureText(candidate).width > 396) {
      write(line, 72, y, titleFont);
      y += 60;
      line = word;
    } else line = candidate;
  }
  write(line, 72, y, titleFont);
  rule(409);

  for (const [index, [value, label]] of facts.entries()) {
    const row = 473 + index * 64;
    write(label, 72, row, "600 26px monospace", ink, 285);
    ctx.textAlign = "right";
    write(value.toLocaleString("en-US"), 468, row, "750 28px monospace", ink, 104);
    ctx.textAlign = "left";
  }
  if (facts.length === 0) write("Your next chapter starts here.", 72, 476, "600 23px monospace", muted);
  rule(646);
  write(demo ? "Demo · Sample GitHub activity" : note, 72, 690, "650 21px monospace", muted);
  write(`Through ${asOf} UTC`, 72, 722, "500 19px monospace", muted);

  // Decorative print bars, derived from the public handle and edition.
  ctx.fillStyle = ink;
  const seed = `${username.toLowerCase()}/${year}`;
  for (let x = 72, i = 0; x < 464; i++) {
    const code = seed.charCodeAt(i % seed.length) + i;
    const width = 1.5 + code % 5;
    ctx.fillRect(x, 780, width, 62);
    x += width + 2 + code % 3;
  }
  canvas.toBlob(onBlob, "image/png");
}

export default function ShareCard({ wrap, colors, demo }) {
  const [image, setImage] = useState(null);
  const [message, setMessage] = useState("");
  const card = wrap.cards.find(({ id }) => id === wrap.defaultCardId);
  const title = wrap.archetypes?.main?.title ?? TITLES[card?.id] ??
    (wrap.route === "open-source" ? "The Upstream Contributor" :
      wrap.route === "builder" ? "The Build Log" : wrap.coverage.state === "partial" ? "The Story So Far" : "The Next Chapter");
  const { activeDays, counts } = wrap.activity ?? {};
  const facts = useMemo(() => [
    [activeDays, activeDays === 1 ? "Active day" : "Active days"],
    [counts?.commit_authored, counts?.commit_authored === 1 ? "Commit" : "Commits"],
    counts?.pr_merged ? [counts.pr_merged, counts.pr_merged === 1 ? "PR merged" : "PRs merged"] :
      counts?.pr_opened ? [counts.pr_opened, counts.pr_opened === 1 ? "PR opened" : "PRs opened"] :
        [counts?.review_submitted, counts?.review_submitted === 1 ? "Review" : "Reviews"],
    [counts?.issue_opened, counts?.issue_opened === 1 ? "Issue opened" : "Issues opened"],
    [counts?.repo_created, counts?.repo_created === 1 ? "Repo created" : "Repos created"],
  ].filter(([value]) => value > 0).slice(0, 3), [activeDays, counts]);
  const note = wrap.coverage.state === "partial" ? "Partial public coverage" :
    facts.length ? "Observed public GitHub activity" : "GitHub year in review";
  const filename = `${wrap.username}-github-wrap-${wrap.year}.png`;

  useEffect(() => {
    let cancelled = false;
    let url;
    try {
      renderPoster({ ...wrap, title, facts, note, demo, colors }, (blob) => {
        if (cancelled) return;
        if (!blob) {
          setMessage("The card image couldn’t be created. Reopen this scene to try again.");
          return;
        }
        url = URL.createObjectURL(blob);
        const file = new File([blob], filename, { type: "image/png" });
        setImage({ url, file, canShare: Boolean(navigator.share && navigator.canShare?.({ files: [file] })) });
      });
    } catch {
      setMessage("The card image couldn’t be created. Reopen this scene to try again.");
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wrap, colors, demo, facts, filename, note, title]);

  async function share() {
    try {
      setMessage("");
      await navigator.share({ files: [image.file] });
    } catch (error) {
      if (error.name !== "AbortError") setMessage("Sharing didn’t open. Download the PNG and upload it from your device.");
    }
  }

  const description = [`@${wrap.username}, ${wrap.year}`, title,
    ...facts.map(([value, label]) => `${value.toLocaleString("en-US")} ${label.toLowerCase()}`),
    demo ? "Demo sample activity" : note].join(". ");

  return (
    <figure className={styles.shareCard} aria-label="Your share card">
      {image ? <img className={styles.sharePoster} src={image.url} alt={description} width="1080" height="1920" />
        : <div className={styles.sharePoster} role="img" aria-label={description} />}
      <figcaption className={styles.shareActions}>
        {image?.canShare && <button type="button" onClick={share}>Share card</button>}
        {image && <a href={image.url} download={filename}>Download PNG</a>}
        {message && <p role="status">{message}</p>}
      </figcaption>
    </figure>
  );
}
