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

const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const HIGHLIGHTS = ["#d9f478", "#bbadff", "#ffb578", "#83e5d2"];

function monthlyActivity(cadence, year, asOf) {
  const through = asOf.startsWith(`${year}-`) ? Number(asOf.slice(5, 7)) : asOf < `${year}-01-01` ? 0 : 12;
  const months = cadence?.monthlyActiveDays?.slice(0, through) ?? [];
  const peak = Math.max(0, ...months);
  if (!peak) return null;
  const busiest = months.flatMap((days, index) => days === peak ? [MONTH.format(Date.UTC(year, index, 1))] : []);
  const activeDays = `${peak} active ${peak === 1 ? "day" : "days"}`;
  const summary = busiest.length === 1 ? `${busiest[0]} led with ${activeDays}` : `${busiest.length} months tied at ${activeDays}`;
  return { months, peak, summary };
}

function renderPoster({ username, year, asOf, title, archetype, facts, languages, monthly, note, demo }, onBlob) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return onBlob(null);
  ctx.scale(2, 2);

  const ground = "#10151d";
  const ink = "#f6f4ec";
  const muted = "#b5bfcb";
  const panel = "#1c2430";
  const write = (text, x, y, font, color = ink, width = 476) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  };
  const tile = (x, y, width, height, color, radius = 17) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 540, 960);
  ctx.strokeStyle = "#283444";
  ctx.lineWidth = 2;
  ctx.font = "850 144px system-ui";
  ctx.strokeText(String(year).slice(-2), 342, 157);
  write("GitHub Wrap", 32, 53, "650 20px monospace", HIGHLIGHTS[0]);
  write(`My ${year}`, 30, 123, "850 64px system-ui");
  write(`@${username}`, 33, 162, "650 23px monospace", muted);

  let y = 194;
  if (facts.length) {
    const [[value, label], ...rest] = facts;
    tile(32, y, 476, 149, HIGHLIGHTS[0]);
    write(label, 52, y + 42, "700 22px system-ui", ground, 436);
    write(value.toLocaleString("en-US"), 48, y + 120, "850 76px system-ui", ground, 436);
    y += 163;
    const column = (476 - Math.max(0, rest.length - 1) * 12) / Math.max(1, rest.length);
    for (const [index, [value, label]] of rest.entries()) {
      const x = 32 + index * (column + 12);
      tile(x, y, column, 112, HIGHLIGHTS[index + 1]);
      write(label, x + 14, y + 34, "700 18px system-ui", ground, column - 28);
      write(value.toLocaleString("en-US"), x + 13, y + 85, "850 43px system-ui", ground, column - 26);
    }
    if (rest.length) y += 126;
  }

  if (languages.length) {
    tile(32, y, 476, 138, panel);
    write("Top repository languages", 50, y + 32, "700 21px system-ui");
    const total = languages.reduce((sum, { repositories }) => sum + repositories, 0);
    let barX = 50;
    for (const [index, { name, repositories }] of languages.entries()) {
      const width = 440 * repositories / total;
      ctx.fillStyle = HIGHLIGHTS[index];
      ctx.fillRect(barX, y + 49, width, 11);
      barX += width;
      const legendX = 50 + index * (440 / languages.length);
      const legendWidth = 440 / languages.length - 12;
      write(name, legendX, y + 91, "750 18px system-ui", HIGHLIGHTS[index], legendWidth);
      write(`${repositories} ${repositories === 1 ? "repo" : "repos"}`, legendX, y + 114, "550 16px monospace", muted, legendWidth);
    }
    y += 152;
  }

  if (monthly) {
    tile(32, y, 476, 154, panel);
    write("Active days by month", 50, y + 31, "700 21px system-ui");
    for (const [index, days] of monthly.months.entries()) {
      const x = 50 + index * 37;
      const height = 48 * days / monthly.peak;
      if (height) tile(x, y + 100 - height, 26, height, days === monthly.peak ? HIGHLIGHTS[0] : "#4d7d79", 3);
    }
    write(monthly.summary, 50, y + 128, "600 18px system-ui", muted, 440);
    y += 168;
  }

  const badgeY = facts.length || languages.length ? y : Math.max(y, 395);
  tile(32, badgeY, 476, 78, "#293449");
  write(archetype ? "Your archetype" : "Your year in review", 51, badgeY + 28, "600 16px monospace", muted, 438);
  write(title, 50, badgeY + 62, "800 31px system-ui", ink, 438);
  write(demo ? "Demo · Sample GitHub activity" : note, 33, 903, "650 17px monospace", muted);
  write(`Through ${asOf} UTC`, 33, 929, "550 16px monospace", muted);
  canvas.toBlob(onBlob, "image/png");
}

export default function ShareCard({ wrap, demo, combinedActivity }) {
  const [includePrivate, setIncludePrivate] = useState(false);
  const [rendered, setRendered] = useState(null);
  const image = rendered?.includePrivate === includePrivate ? rendered : null;
  const [message, setMessage] = useState("");
  const card = wrap.cards.find(({ id }) => id === wrap.defaultCardId);
  const archetype = wrap.archetypes?.main?.title;
  const title = archetype ?? TITLES[card?.id] ??
    (wrap.route === "open-source" ? "The Upstream Contributor" :
      wrap.route === "builder" ? "The Build Log" : wrap.coverage.state === "partial" ? "The Story So Far" : "The Next Chapter");
  const activity = includePrivate ? combinedActivity : wrap.activity;
  const monthly = useMemo(() => monthlyActivity(activity?.cadence, wrap.year, wrap.asOf), [activity, wrap.year, wrap.asOf]);
  const facts = useMemo(() => {
    const { activeDays, counts, cadence } = activity ?? {};
    return [
      [counts?.commit_authored, "Commits"], [cadence?.longestStreak, "Longest streak (days)"],
      [activeDays, "Active days"], [counts?.pr_merged, "PRs merged"],
      [counts?.pr_opened, "PRs opened"], [counts?.review_submitted, "Reviews"],
      [counts?.issue_opened, "Issues opened"], [counts?.repo_created, "Repos created"],
    ].filter(([value]) => value > 0).slice(0, 4);
  }, [activity]);
  const languages = useMemo(() => (wrap.activity?.languages ?? []).filter(({ repositories }) => repositories > 0).slice(0, 3), [wrap.activity]);
  const note = includePrivate ? "Public and private activity" : wrap.coverage.state === "partial" ? "Partial public coverage" :
    facts.length ? "Observed public GitHub activity" : "GitHub year in review";
  const filename = `${wrap.username}-github-wrap-${wrap.year}.png`;

  useEffect(() => {
    let cancelled = false;
    let url;
    try {
      renderPoster({ username: wrap.username, year: wrap.year, asOf: wrap.asOf, title, archetype, facts, languages, monthly, note, demo }, (blob) => {
        if (cancelled) return;
        if (!blob) {
          setMessage("The card image couldn’t be created. Reopen this scene to try again.");
          return;
        }
        url = URL.createObjectURL(blob);
        const file = new File([blob], filename, { type: "image/png" });
        setRendered({ url, file, includePrivate, canShare: Boolean(navigator.share && navigator.canShare?.({ files: [file] })) });
      });
    } catch {
      setMessage("The card image couldn’t be created. Reopen this scene to try again.");
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wrap, demo, facts, languages, monthly, filename, note, title, archetype, includePrivate]);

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
    ...languages.map(({ name, repositories }) => `${name}, primary in ${repositories} ${repositories === 1 ? "repo" : "repos"}`),
    monthly?.summary, demo ? "Demo sample activity" : note].filter(Boolean).join(". ");

  return (
    <figure className={styles.shareCard} aria-label="Your share card">
      {combinedActivity && <div className={styles.shareOptions}>
        <p>{includePrivate ? "Share card with private counts" : "Public share card"}</p>
        <label><input type="checkbox" checked={includePrivate} onChange={(event) => {
          setMessage("");
          setIncludePrivate(event.target.checked);
        }} /> Include private activity counts</label>
      </div>}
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
