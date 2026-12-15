"use client";

import { useEffect, useMemo, useState } from "react";
import YearComparison from "./YearComparison.jsx";
import GlareHover from "./reactbits/GlareHover.jsx";
import { drawBrand, loadLogo } from "../lib/brand.js";
import { contributionPeaks, formatPercent, languageBreakdown, wrapArchetypes } from "../lib/story-slides.js";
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

const CARD_DEFS = [
  { id: "self", heading: "Your Developer Self", accent: "#d9f875" },
  { id: "moments", heading: "Your Top Moments", accent: "#a1a2f7" },
  { id: "year", heading: "Your Year in Code", accent: "#ff785c" },
];

const SUMMARY_CARDS = [{ ...CARD_DEFS[0], heading: "Your GitHub Wrap" }];

const MONTH = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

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

function drawPosterArt(ctx, ground, accent) {
  const width = 540;
  const height = 408;
  const glow = ctx.createRadialGradient(width * 0.72, height * 0.28, 12, width * 0.72, height * 0.28, 280);
  glow.addColorStop(0, `${accent}33`);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const fade = ctx.createLinearGradient(0, height * .42, 0, height);
  fade.addColorStop(0, "transparent");
  fade.addColorStop(1, ground);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height + 1);
  ctx.fillStyle = accent;
  ctx.fillRect(32, 34, 35, 3);
}

function drawFooter(ctx, { year, accent, note, demo }) {
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(54, 906, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#141416";
  ctx.font = "850 13px system-ui";
  ctx.fillText(String(year).slice(-2), 45, 911, 22);

  ctx.fillStyle = "#8a8a93";
  ctx.font = "550 13px monospace";
  ctx.fillText(demo ? "DEMO · SAMPLE ACTIVITY" : note.toUpperCase(), 34, 944, 472);
}

function summaryRows(summary) {
  const { month, weekday } = contributionPeaks(summary);
  return [
    ["Contributions", summary.contributions.toLocaleString("en-US")],
    ["Longest streak", `${summary.streak} ${summary.streak === 1 ? "day" : "days"}`],
    ["Public repo stars", summary.stars.toLocaleString("en-US")],
    ["Busiest month", month.names.join(" / ") || "—"],
    ["Busiest weekday", weekday.names.join(" / ") || "—"],
  ];
}

function renderPoster(cardDef, data, onBlob) {
  const { username, year, title, archetype, facts, languages, topRepos, monthly, note, demo, summary, logo } = data;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return onBlob(null);
  ctx.scale(2, 2);

  const ground = "#141416";
  const ink = "#ffffff";
  const muted = "#b3b3b3";
  const accent = cardDef.accent;

  const write = (text, x, y, font, color = ink, width = 460) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  };
  const tile = (x, y, width, height, color, radius = 14) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 540, 960);
  drawPosterArt(ctx, ground, accent);

  if (summary) {
    // Subtle atmospheric grid + secondary periwinkle glow
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    for (let gx = 44; gx < 540; gx += 44) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, 960); ctx.stroke();
    }
    for (let gy = 44; gy < 960; gy += 44) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(540, gy); ctx.stroke();
    }
    const blGlow = ctx.createRadialGradient(80, 780, 10, 80, 780, 320);
    blGlow.addColorStop(0, "rgba(161, 162, 247, 0.16)");
    blGlow.addColorStop(1, "transparent");
    ctx.fillStyle = blGlow;
    ctx.fillRect(0, 0, 540, 960);

    // Header pill + identity
    tile(32, 54, 162, 30, "rgba(217, 248, 117, 0.12)", 15);
    ctx.strokeStyle = "rgba(217, 248, 117, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(32, 54, 162, 30, 15); ctx.stroke();
    write(`GITHUB WRAP ${year}`, 48, 74, "750 13px system-ui", accent, 140);

    write(summary.name, 32, 136, "850 44px system-ui", ink, 476);
    write(`@${username}`, 32, 170, "600 20px system-ui", "#a1a2f7", 240);
    if (archetype) {
      const pillW = Math.min(240, Math.max(130, archetype.length * 10.5 + 32));
      tile(32, 188, pillW, 32, "rgba(255, 255, 255, 0.07)", 16);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath(); ctx.roundRect(32, 188, pillW, 32, 16); ctx.stroke();
      write(archetype, 48, 209, "700 15px system-ui", accent, pillW - 24);
    }

    // Hero Contributions + Streak Banner
    tile(32, 248, 476, 130, "#191c22", 22);
    ctx.strokeStyle = "rgba(217, 248, 117, 0.35)";
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.roundRect(32, 248, 476, 130, 22); ctx.stroke();

    write("CONTRIBUTIONS", 54, 282, "750 13px system-ui", accent, 200);
    write(summary.contributions.toLocaleString("en-US"), 54, 348, "900 58px system-ui", ink, 250);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath(); ctx.moveTo(314, 272); ctx.lineTo(314, 354); ctx.stroke();

    write("LONGEST STREAK", 336, 282, "750 13px system-ui", "#78e5d8", 160);
    write(`${summary.streak} ${summary.streak === 1 ? "day" : "days"}`, 336, 338, "850 34px system-ui", ink, 160);

    // 3-Column Peak / Stars Bento Row
    const { month, weekday } = contributionPeaks(summary);
    const miniTiles = [
      { label: "STARS", value: summary.stars.toLocaleString("en-US"), color: "#ff8c6b" },
      { label: "PEAK MONTH", value: month.names[0] || "—", color: "#78e5d8" },
      { label: "PEAK DAY", value: weekday.names[0] || "—", color: "#a1a2f7" },
    ];
    miniTiles.forEach((item, idx) => {
      const tx = 32 + idx * 163;
      tile(tx, 394, 150, 96, "#17191f", 18);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(tx, 394, 150, 96, 18); ctx.stroke();
      write(item.label, tx + 16, 424, "750 12px system-ui", item.color, 118);
      write(item.value, tx + 16, 466, "850 24px system-ui", ink, 118);
    });

    // Top Languages Card with Stacked Ribbon + Bars
    const langs = languageBreakdown(summary).slice(0, 6);
    const langColors = ["#d9f875", "#78e5d8", "#f5ce6b", "#ff8c6b", "#a1a2f7", "#a1a1aa"];
    tile(32, 508, 476, 344, "#17191f", 22);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(32, 508, 476, 344, 22); ctx.stroke();

    write("TOP LANGUAGES", 54, 544, "750 13px system-ui", accent, 200);

    // Stacked proportional ribbon
    const totalPct = langs.reduce((sum, l) => sum + l.percent, 0) || 100;
    let rx = 54;
    const ribbonW = 432;
    langs.forEach((l, idx) => {
      const segW = Math.max(4, (l.percent / totalPct) * ribbonW - 3);
      tile(rx, 562, segW, 12, langColors[idx % langColors.length], 6);
      rx += (l.percent / totalPct) * ribbonW;
    });

    langs.forEach(({ name, percent }, index) => {
      const y = 612 + index * 39;
      const c = langColors[index % langColors.length];
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(61, y - 6, 5, 0, Math.PI * 2); ctx.fill();
      write(name, 78, y, "750 18px system-ui", ink, 220);

      // Subtle track + fill
      tile(300, y - 10, 116, 6, "rgba(255,255,255,0.08)", 3);
      tile(300, y - 10, Math.max(6, (percent / 100) * 116), 6, c, 3);

      write(formatPercent(percent), 426, y, "700 15px monospace", c, 64);
    });
  } else if (cardDef.id === "self") {
    ctx.fillStyle = "#ff785c";
    ctx.beginPath();
    ctx.arc(270, 198, 128, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ground;
    ctx.font = "900 156px system-ui";
    ctx.textAlign = "center";
    ctx.fillText((username[0] ?? "G").toUpperCase(), 270, 252);
    ctx.textAlign = "left";

    const mainFact = facts[0] ?? [0, "Commits"];
    write(mainFact[1], 38, 490, "650 18px system-ui", accent, 200);
    write(mainFact[0].toLocaleString("en-US"), 38, 546, "850 52px system-ui", accent, 200);

    write("Developer Status", 268, 490, "650 18px system-ui", accent, 234);
    write(title, 268, 534, "800 32px system-ui", accent, 234);

    write("Peak Activity", 38, 668, "650 18px system-ui", accent, 460);
    write(monthly?.summary ?? (facts[1] ? `${facts[1][0]} ${facts[1][1].toLowerCase()}` : "Observed GitHub year"), 38, 712, "800 28px system-ui", accent, 460);
  } else if (cardDef.id === "moments") {
    const lang0 = languages[0];
    const repo0 = topRepos[0];
    const stat1 = facts[1] ?? facts[0];

    tile(56, 62, 168, 168, "#1b1c20", 16);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 62, 168, 168);
    write("TOP LANG", 74, 102, "700 13px monospace", accent, 132);
    write(lang0?.name ?? "Code", 74, 152, "800 24px system-ui", ink, 132);
    write(lang0 ? `${lang0.repositories} repos` : `${year}`, 74, 184, "600 15px system-ui", muted, 132);

    tile(298, 42, 178, 178, "#16171b", 16);
    ctx.strokeRect(298, 42, 178, 178);
    write("TOP REPO", 316, 84, "700 13px monospace", "#71e6d8", 142);
    write(repo0?.name?.split("/").pop() ?? username, 316, 136, "800 22px system-ui", ink, 142);
    write(repo0 ? `${repo0.activeDays} active days` : "Featured", 316, 168, "600 15px system-ui", muted, 142);

    tile(178, 186, 184, 184, "#202128", 16);
    ctx.strokeRect(178, 186, 184, 184);
    write("HIGHLIGHT", 198, 228, "700 13px monospace", "#d9f875", 144);
    write(stat1 ? stat1[0].toLocaleString("en-US") : String(year), 198, 286, "850 42px system-ui", ink, 144);
    write(stat1 ? stat1[1] : "Wrapped", 198, 322, "600 15px system-ui", muted, 144);

    write("Top Language", 38, 490, "650 18px system-ui", accent, 210);
    write(lang0?.name ?? "GitHub", 38, 534, "800 32px system-ui", accent, 210);
    write(lang0 ? `${lang0.repositories} repositories` : "", 38, 566, "600 16px system-ui", muted, 210);

    write("Top Project", 272, 490, "650 18px system-ui", accent, 230);
    write(repo0?.name?.split("/").pop() ?? title, 272, 534, "800 32px system-ui", accent, 230);
    write(repo0 ? `${repo0.activeDays} active days` : "", 272, 566, "600 16px system-ui", muted, 230);

    write("Archetype", 38, 668, "650 18px system-ui", accent, 460);
    write(title, 38, 712, "800 32px system-ui", accent, 460);
  } else {
    tile(135, 58, 270, 270, "#18181c", 18);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(135, 58, 270, 270);
    write(`@${username}`, 158, 104, "700 20px system-ui", accent, 224);
    write(title, 158, 144, "850 24px system-ui", ink, 224);
    if (monthly) {
      for (const [i, days] of monthly.months.entries()) {
        const bx = 158 + i * 19;
        const bh = Math.max(4, Math.round((86 * days) / monthly.peak));
        tile(bx, 294 - bh, 12, bh, days === monthly.peak ? accent : "#4f6d73", 3);
      }
    }

    write("Top Projects", 38, 462, "650 17px system-ui", accent, 215);
    (topRepos.length ? topRepos : [{ name: title }]).slice(0, 5).forEach((repo, i) => {
      write(`${i + 1} ${repo.name.split("/").pop()}`, 38, 498 + i * 34, "750 20px system-ui", ink, 215);
    });

    write("Top Languages", 282, 462, "650 17px system-ui", accent, 220);
    (languages.length ? languages : [{ name: "Code" }]).slice(0, 5).forEach((lang, i) => {
      write(`${i + 1} ${lang.name}`, 282, 498 + i * 34, "750 20px system-ui", ink, 220);
    });

    const f0 = facts[0] ?? [0, "Commits"];
    write(f0[1], 38, 714, "650 17px system-ui", accent, 210);
    write(f0[0].toLocaleString("en-US"), 38, 764, "850 44px system-ui", accent, 210);

    write("Top Language", 282, 714, "650 17px system-ui", accent, 220);
    write(languages[0]?.name ?? "GitHub", 282, 764, "850 38px system-ui", accent, 220);
  }

  drawFooter(ctx, { year, accent, note, demo });
  drawBrand(ctx, logo);
  canvas.toBlob(onBlob, "image/png");
}

export default function ShareCard({ wrap, demo }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [rendered, setRendered] = useState({});
  const [message, setMessage] = useState("");
  const summary = wrap.summary;
  const cardDefs = summary ? SUMMARY_CARDS : CARD_DEFS;
  const card = wrap.cards.find(({ id }) => id === wrap.defaultCardId);
  const archetype = wrapArchetypes(wrap.archetypes)[0]?.title;
  const title = archetype ?? TITLES[card?.id] ??
    (wrap.route === "open-source" ? "The Upstream Contributor" :
      wrap.route === "builder" ? "The Build Log" : wrap.coverage.state === "partial" ? "The Story So Far" : "The Next Chapter");
  const activity = wrap.activity;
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
  const languages = useMemo(() => (activity?.languages ?? []).filter(({ repositories }) => repositories > 0).slice(0, 5), [activity]);
  const topRepos = useMemo(() => (activity?.topRepos ?? []).slice(0, 5), [activity]);
  const note = summary ? (summary.calendarSource === "public" ? "GitHub profile activity and public repos" : "GitHub API activity and public repos") : wrap.coverage.state === "partial" ? "Partial public coverage" :
    facts.length ? "Observed public GitHub activity" : "GitHub year in review";

  useEffect(() => {
    let cancelled = false;
    const urls = [];
    async function preparePosters() {
      const logo = await loadLogo();
      for (const cardDef of cardDefs) {
        if (cancelled) return;
        const suffix = cardDef.id === "self" ? "" : `-${cardDef.id}`;
        const filename = `${wrap.username}-github-wrap-${wrap.year}${suffix}.png`;
        const blob = await new Promise((resolve) => {
          renderPoster(cardDef, { username: wrap.username, year: wrap.year, title, archetype, facts, languages, topRepos, monthly, note, demo, summary, logo }, resolve);
        });
        if (cancelled) return;
        if (!blob) throw new Error("PNG encoding failed");
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const file = new File([blob], filename, { type: "image/png" });
        setRendered((prev) => ({
          ...prev,
          [cardDef.id]: { url, file, filename, canShare: Boolean(navigator.share && navigator.canShare?.({ files: [file] })) },
        }));
      }
    }
    preparePosters().catch(() => {
      if (!cancelled) setMessage("The card image couldn’t be created. Reopen this scene to try again.");
    });
    return () => {
      cancelled = true;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [wrap.username, wrap.year, title, archetype, facts, languages, topRepos, monthly, note, demo, cardDefs, summary]);

  const activeDef = cardDefs[activeIndex];
  const activeImage = rendered[activeDef.id];

  async function share() {
    if (!activeImage) return;
    try {
      setMessage("");
      if (activeImage.canShare) await navigator.share({ files: [activeImage.file] });
      else {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": activeImage.file })]);
        setMessage("Card image copied.");
      }
    } catch (error) {
      if (error.name !== "AbortError") setMessage("Sharing didn’t open. Download the PNG and upload it from your device.");
    }
  }

  const description = summary ? [
    `@${wrap.username}, ${wrap.year}`, ...(archetype ? [archetype] : []), ...summaryRows(summary).map(([label, value]) => `${label} ${value}`),
    ...languageBreakdown(summary).map(({ name, percent }) => `${name} ${formatPercent(percent)}`),
  ].join(". ") : [`@${wrap.username}, ${wrap.year}`, title,
    ...facts.map(([value, label]) => `${value.toLocaleString("en-US")} ${label.toLowerCase()}`),
    ...languages.slice(0, 3).map(({ name, repositories }) => `${name}, primary in ${repositories} ${repositories === 1 ? "repo" : "repos"}`),
    monthly?.summary, demo ? "Demo sample activity" : note].filter(Boolean).join(". ");

  return (
    <figure className={styles.shareCard} aria-label="Your share card">
      <h4 className={styles.shareTitle} style={{ color: activeDef.accent }}>{activeDef.heading}</h4>
      <div className={styles.sharePreview}>
        <div className={styles.sharePoster}>
          {activeImage ? (
            <GlareHover width="100%" height="100%" borderRadius="var(--radius-card)"
              glareColor={activeDef.accent} glareOpacity={0.17}>
              <img src={activeImage.url} alt={description} width="1080" height="1920" />
            </GlareHover>
          ) : (
            <p role="status">{message || "Preparing your preview…"}</p>
          )}
        </div>
      </div>
      {!summary && <div className={styles.shareChoices} role="group" aria-label="Choose a share card">
        {cardDefs.map((cardDef, idx) => (
          <button
            key={cardDef.id}
            type="button"
            aria-pressed={idx === activeIndex}
            onClick={() => setActiveIndex(idx)}
          >
            {cardDef.heading}
          </button>
        ))}
      </div>}
      <figcaption className={styles.shareActions}>
        {activeImage?.canShare && <button type="button" onClick={share}>Share card</button>}
        {summary && activeImage && !activeImage.canShare && navigator.clipboard?.write && typeof ClipboardItem !== "undefined" &&
          <button type="button" onClick={share}>Copy card image</button>}
        {activeImage && <a href={activeImage.url} download={activeImage.filename}>Download PNG</a>}
        {summary?.previousCalendar !== undefined && <YearComparison wrap={wrap} />}
        {activeImage && message && <p role="status">{message}</p>}
      </figcaption>
    </figure>
  );
}
