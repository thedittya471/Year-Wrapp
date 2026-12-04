"use client";

import { useEffect, useMemo, useState } from "react";
import YearComparison from "./YearComparison.jsx";
import TiltedCard from "./reactbits/TiltedCard.jsx";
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
  { id: "self", heading: "Your Developer Self", accent: "#d9f875", swirl: ["#d9f875", "#71e6d8", "#ff785c", "#a1a2f7"] },
  { id: "moments", heading: "Your Top Moments", accent: "#a1a2f7", swirl: ["#a1a2f7", "#71e6d8", "#d9f875", "#ff785c"] },
  { id: "year", heading: "Your Year in Code", accent: "#ff785c", swirl: ["#ff785c", "#f5ce6b", "#71e6d8", "#a1a2f7"] },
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

function drawThermalTop(ctx, swirlColors) {
  const topH = 408;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 540, topH);
  ctx.clip();

  const blobs = [
    [120, 120, 260, swirlColors[1], 0.55],
    [410, 90, 250, swirlColors[2], 0.55],
    [270, 210, 240, swirlColors[0], 0.5],
    [450, 290, 220, swirlColors[3], 0.45],
  ];
  for (const [x, y, r, color, alpha] of blobs) {
    const grad = ctx.createRadialGradient(x, y, 8, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.55, color + "55");
    grad.addColorStop(1, "rgba(20, 20, 22, 0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 540, topH);
  }

  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = swirlColors[i % swirlColors.length];
    ctx.lineWidth = 22 - i * 2;
    ctx.beginPath();
    ctx.ellipse(270 + (i % 2 ? 40 : -35), 140 + i * 22, 260 - i * 24, 110 - i * 8, (i - 2) * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const fade = ctx.createLinearGradient(0, topH - 110, 0, topH);
  fade.addColorStop(0, "rgba(20, 20, 22, 0)");
  fade.addColorStop(1, "#141416");
  ctx.fillStyle = fade;
  ctx.fillRect(0, topH - 110, 540, 110);
  ctx.restore();
}

function drawFooter(ctx, { username, year, accent, note, demo }) {
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(54, 906, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#141416";
  ctx.font = "850 13px system-ui";
  ctx.fillText(String(year).slice(-2), 45, 911, 22);

  ctx.fillStyle = accent;
  ctx.font = "750 15px monospace";
  ctx.fillText(`GITHUB.COM/WRAPPED · @${username.toUpperCase()}`, 144, 911, 360);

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
  const { username, year, title, archetype, facts, languages, topRepos, monthly, note, demo, summary } = data;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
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
  drawThermalTop(ctx, cardDef.swirl);

  if (summary) {
    tile(32, 92, 476, 200, ground, 22);
    write(`GitHub Wrap ${year}`, 51, 148, "750 26px system-ui", accent, 438);
    write(summary.name, 51, 213, "850 48px system-ui", ink, 438);
    write(`@${username}`, 51, 255, "600 22px system-ui", muted, 438);
    if (archetype) write(archetype, 51, 282, "750 20px system-ui", accent, 438);
    for (const [index, [label, value]] of summaryRows(summary).entries()) {
      const x = index % 2 === 0 ? 38 : 282;
      const y = 360 + Math.floor(index / 2) * 88;
      write(label, x, y, "650 17px system-ui", accent, 216);
      write(value, x, y + 38, "800 32px system-ui", ink, 216);
    }
    write("Top languages", 38, 638, "650 17px system-ui", accent);
    languageBreakdown(summary).forEach(({ name, percent }, index) => {
      const y = 670 + index * 31;
      write(name, 38, y, "750 20px system-ui", ink, 365);
      write(formatPercent(percent), 430, y, "700 17px monospace", accent, 72);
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

  drawFooter(ctx, { username, year, accent, note, demo });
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
    try {
      for (const cardDef of cardDefs) {
        const suffix = cardDef.id === "self" ? "" : `-${cardDef.id}`;
        const filename = `${wrap.username}-github-wrap-${wrap.year}${suffix}.png`;
        renderPoster(cardDef, { username: wrap.username, year: wrap.year, title, archetype, facts, languages, topRepos, monthly, note, demo, summary }, (blob) => {
          if (cancelled) return;
          if (!blob) {
            setMessage("The card image couldn’t be created. Reopen this scene to try again.");
            return;
          }
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const file = new File([blob], filename, { type: "image/png" });
          setRendered((prev) => ({
            ...prev,
            [cardDef.id]: { url, file, filename, canShare: Boolean(navigator.share && navigator.canShare?.({ files: [file] })) },
          }));
        });
      }
    } catch {
      setMessage("The card image couldn’t be created. Reopen this scene to try again.");
    }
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
      <div className={styles.shareCarousel}>
        {cardDefs.map((cardDef, idx) => {
          const item = rendered[cardDef.id];
          const offset = idx - activeIndex;
          const isCurrent = offset === 0;
          return (
            <div
              key={cardDef.id}
              className={styles.shareSlide}
              data-active={isCurrent}
              style={{
                "--offset": offset,
                zIndex: isCurrent ? 2 : 1,
                opacity: Math.abs(offset) > 1 ? 0 : isCurrent ? 1 : 0.42,
                transform: `translateX(calc(var(--offset) * 108%)) scale(${isCurrent ? 1 : 0.86})`,
              }}
              onClick={() => { if (!isCurrent) setActiveIndex(idx); }}
            >
              {item ? (
                <div className={styles.sharePosterWrap}>
                  <TiltedCard
                    imageSrc={item.url}
                    altText={isCurrent ? description : cardDef.heading}
                    containerWidth="100%"
                    containerHeight="100%"
                    imageWidth="100%"
                    imageHeight="100%"
                    scaleOnHover={isCurrent ? 1.03 : 1}
                    rotateAmplitude={isCurrent ? 10 : 0}
                    showTooltip={false}
                    radius={22}
                    glare={isCurrent ? 0.48 : 0}
                    glareColor={cardDef.accent}
                    shadow={0.55}
                    intro={false}
                  />
                </div>
              ) : (
                <div className={styles.sharePoster} role={isCurrent ? "img" : undefined} aria-label={isCurrent ? description : undefined} />
              )}
            </div>
          );
        })}
      </div>
      {!summary && <div className={styles.shareDots} role="tablist" aria-label="Choose a share card">
        {cardDefs.map((cardDef, idx) => (
          <button
            key={cardDef.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            aria-label={cardDef.heading}
            className={styles.shareDot}
            data-active={idx === activeIndex}
            onClick={() => setActiveIndex(idx)}
          />
        ))}
      </div>}
      <figcaption className={styles.shareActions}>
        {activeImage?.canShare && <button type="button" onClick={share}>Share card</button>}
        {summary && activeImage && !activeImage.canShare && navigator.clipboard?.write && typeof ClipboardItem !== "undefined" &&
          <button type="button" onClick={share}>Copy card image</button>}
        {activeImage && <a href={activeImage.url} download={activeImage.filename}>Download PNG</a>}
        {summary?.previousCalendar !== undefined && <YearComparison wrap={wrap} />}
        {message && <p role="status">{message}</p>}
      </figcaption>
    </figure>
  );
}
