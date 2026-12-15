"use client";

import { Flame, GitMerge, Sparkles, Star, Terminal } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import ASCIIText from "./reactbits/ASCIIText.jsx";
import BlurText from "./reactbits/BlurText.jsx";
import BorderGlow from "./reactbits/BorderGlow.jsx";
import CircularText from "./reactbits/CircularText.jsx";
import Counter from "./reactbits/Counter.jsx";
import CountUp from "./reactbits/CountUp.jsx";
import DecryptedText from "./reactbits/DecryptedText.jsx";
import DepthCarousel from "./reactbits/DepthCarousel.jsx";
import DepthText from "./reactbits/DepthText.jsx";
import FadeContent from "./reactbits/FadeContent.jsx";
import FoldText from "./reactbits/FoldText.jsx";
import GradientText from "./reactbits/GradientText.jsx";
import HoloCard from "./reactbits/HoloCard.jsx";
import OptionWheel from "./reactbits/OptionWheel.jsx";
import Orb from "./reactbits/Orb.jsx";
import PixelCard from "./reactbits/PixelCard.jsx";
import ProfileCard from "./reactbits/ProfileCard.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import SplitFlapText from "./reactbits/SplitFlapText.jsx";
import SplitText from "./reactbits/SplitText.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import { formatPercent } from "../lib/story-slides.js";
import styles from "./StoryPlayer.module.css";

const ARRIVAL = [0.22, 1, 0.36, 1];
const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const LANGUAGE_COLORS = ["#d9f875", "#7ee0cd", "#f5ce6b", "#ff8c6b", "#93c5fd", "#a1a1aa"];

function Count({ value, reduced }) {
  return (
    <>
      <span aria-hidden="true">
        <CountUp
          from={reduced ? value : 0}
          to={value}
          duration={reduced ? 0 : 0.72}
          separator=","
          easing="expo"
          trigger="load"
        />
      </span>
      <span className="sr-only">{value.toLocaleString()}</span>
    </>
  );
}

function buildWavePaths(points, baseLineY) {
  if (!points.length) return { line: "", area: "" };
  if (points.length === 1) {
    const p = points[0];
    return { line: `M ${p.x} ${p.y}`, area: `M ${p.x} ${baseLineY} L ${p.x} ${p.y} L ${p.x} ${baseLineY} Z` };
  }
  let line = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    line += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  const area = `${line} L ${last.x.toFixed(1)} ${baseLineY} L ${points[0].x.toFixed(1)} ${baseLineY} Z`;
  return { line, area };
}

function YearActivityExplorer({ scene, reduced }) {
  const months = scene.months ?? [];
  const peak = Math.max(1, ...months);
  const defaultIdx = Math.max(0, months.indexOf(peak));
  const [activeIdx, setActiveIdx] = useState(defaultIdx);

  const W = 800;
  const H = 220;
  const padX = 34;
  const topY = 34;
  const baseY = 182;
  const stepX = months.length > 1 ? (W - padX * 2) / (months.length - 1) : 0;

  const points = months.map((days, idx) => ({
    x: padX + idx * stepX,
    y: baseY - (days / peak) * (baseY - topY),
    days,
    idx,
    short: MONTH_SHORT.format(Date.UTC(2000, idx, 1)),
    long: MONTH_LONG.format(Date.UTC(2000, idx, 1)),
  }));

  const { line, area } = buildWavePaths(points, baseY);
  const activePoint = points[activeIdx] ?? points[0];

  return (
    <div className={styles.activityWaveStage}>
      <div className={styles.activityWaveHeader}>
        <div className={styles.activityTitleGroup}>
          <span className={styles.activityBadge}>
            <ShinyText
              text="Observed activity"
              color="#78e5d8"
              shineColor="#ffffff"
              speed={1.5}
              trigger="view"
              disabled={Boolean(reduced)}
            />
          </span>
          <h3 className={styles.statHeadline}>
            <StatHeadlineText scene={scene} reduced={reduced} />
          </h3>
        </div>
        {scene.caption && <p className={styles.activityLead}>{scene.caption}</p>}
      </div>

      {months.length > 0 && (
        <SpotlightCard
          className={styles.activityWaveCard}
          spotlightColor="#78e5d8"
          intensity={0.18}
          spotlightSize={360}
          borderGlow={0.65}
          theme="dark"
        >
          <div className={styles.activityWaveInner}>
            <svg
              className={styles.activityWaveSvg}
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Monthly observed active days wave chart"
            >
              <defs>
                <linearGradient id="activity-wave-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#78e5d8" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#78e5d8" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="activity-wave-stroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#78e5d8" stopOpacity="0.55" />
                  <stop offset="65%" stopColor="#78e5d8" stopOpacity="1" />
                  <stop offset="100%" stopColor="#d9f875" stopOpacity="1" />
                </linearGradient>
              </defs>

              <line x1={padX} y1={baseY} x2={W - padX} y2={baseY} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <line x1={padX} y1={(topY + baseY) / 2} x2={W - padX} y2={(topY + baseY) / 2} stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="4 6" />

              <motion.path
                d={area}
                fill="url(#activity-wave-fill)"
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.7, delay: reduced ? 0 : 0.2 }}
              />
              <motion.path
                d={line}
                fill="none"
                stroke="url(#activity-wave-stroke)"
                strokeWidth="3.5"
                strokeLinecap="round"
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: reduced ? 0 : 0.9, ease: ARRIVAL }}
              />

              {activePoint && (
                <g aria-hidden="true">
                  <line
                    x1={activePoint.x}
                    y1={activePoint.y}
                    x2={activePoint.x}
                    y2={baseY}
                    stroke="rgba(120, 229, 216, 0.35)"
                    strokeWidth="1.5"
                    strokeDasharray="3 4"
                  />
                  <circle cx={activePoint.x} cy={activePoint.y} r="10" fill="rgba(120, 229, 216, 0.2)" />
                  <circle cx={activePoint.x} cy={activePoint.y} r="4.5" fill="#ffffff" stroke="#78e5d8" strokeWidth="2.5" />
                  <text
                    x={activePoint.x}
                    y={Math.max(24, activePoint.y - 16)}
                    textAnchor={activeIdx === 0 ? "start" : activeIdx === months.length - 1 ? "end" : "middle"}
                    className={styles.activityWaveTooltip}
                  >
                    {activePoint.short} · {activePoint.days}d
                  </text>
                </g>
              )}

              {points.map((pt) => {
                const isActive = pt.idx === activeIdx;
                return (
                  <g
                    key={pt.idx}
                    className={styles.activityWaveNode}
                    onMouseEnter={() => setActiveIdx(pt.idx)}
                    onClick={() => setActiveIdx(pt.idx)}
                  >
                    <circle cx={pt.x} cy={pt.y} r="18" fill="transparent" />
                    <text
                      x={pt.x}
                      y={H - 10}
                      textAnchor="middle"
                      className={styles.activityWaveLabel}
                      fill={isActive ? "#78e5d8" : "rgba(255,255,255,0.48)"}
                    >
                      {pt.short}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </SpotlightCard>
      )}

      {scene.facts?.length > 0 && (
        <dl className={styles.activityBigStats}>
          {scene.facts.map(([value, label]) => (
            <div key={label} className={styles.activityBigStat}>
              <dd>
                <Count value={value} reduced={reduced} />
              </dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function MonthChart({ months, reduced }) {
  const peak = Math.max(1, ...months);
  return (
    <SpotlightCard
      className={styles.monthCard}
      theme="dark"
      spotlightColor="#78e5d8"
      intensity={0.2}
      borderGlow={0.7}
      grain={0.14}
    >
      <ol className={styles.monthChart} role="list" aria-label="Observed active days by month">
        {months.map((days, index) => {
          const date = Date.UTC(2000, index, 1);
          const isPeak = days === peak;
          return (
            <li key={index} data-peak={isPeak}>
              <span className="sr-only">
                {MONTH_LONG.format(date)} {days} active {days === 1 ? "day" : "days"}
              </span>
              <span className={styles.monthBarCount} aria-hidden="true">
                {days}
              </span>
              <span className={styles.monthTrack} aria-hidden="true">
                <motion.i
                  style={{ height: `${Math.max(8, (100 * days) / peak)}%` }}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: reduced ? 0 : 0.65, delay: reduced ? 0 : 0.28 + index * 0.04, ease: ARRIVAL }}
                />
              </span>
              <span className={styles.monthLabel} aria-hidden="true">
                {MONTH_SHORT.format(date)}
              </span>
            </li>
          );
        })}
      </ol>
    </SpotlightCard>
  );
}

function LanguagePie({ shares, label, headline, caption, reduced }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const entries = shares.filter(({ percent }) => percent > 0);
  if (!entries.length) return <p className={styles.caption}>GitHub reported no language data for these repositories.</p>;

  const activeIndex = entries[selectedIndex] ? selectedIndex : 0;
  const active = entries[activeIndex];
  const activeColor = LANGUAGE_COLORS[activeIndex % LANGUAGE_COLORS.length];
  const total = entries.reduce((sum, { percent }) => sum + percent, 0);
  let angle = 0;
  const slices = entries.map(({ percent }, index) => {
    const start = angle;
    angle = index === entries.length - 1 ? 360 : angle + 360 * percent / total;
    const span = angle - start;
    const gap = entries.length > 1 ? Math.min(3, span / 5) : 0;
    const middle = (start + span / 2) * Math.PI / 180;
    return {
      "--slice-color": LANGUAGE_COLORS[index % LANGUAGE_COLORS.length],
      "--slice-start": `${start + gap / 2}deg`,
      "--slice-span": `${span - gap}deg`,
      "--slice-x": `${7 * Math.sin(middle)}px`,
      "--slice-y": `${-7 * Math.cos(middle)}px`,
    };
  });
  return (
    <div className={styles.langRedesign}>
      <div className={styles.langHeroBand}>
        <div className={styles.langHeadCol}>
          <h3 className={styles.statHeadline}>
            <GradientText colors={["#ffffff", activeColor, "#a1a2f7"]} animationSpeed={5}>
              <SplitText
                text={headline}
                splitType="words"
                effect="rise"
                trigger="load"
                delay={30}
                duration={0.55}
                textAlign="inherit"
                tag="span"
              />
            </GradientText>
          </h3>
          {caption && <p className={styles.caption}>{caption}</p>}
        </div>
        <div className={styles.langAsciiStage} aria-hidden="true">
          {reduced ? (
            <strong className={styles.langAsciiFallback} style={{ color: activeColor }}>{active.name}</strong>
          ) : (
            <ASCIIText
              key={active.name}
              text={active.name}
              asciiFontSize={7}
              textColor={activeColor}
              colors={[activeColor, "#d9f875", "#a1a2f7"]}
              waves={0.85}
              waveSpeed={0.9}
              chroma={0.9}
              scramble={0.45}
              clickRipple
            />
          )}
        </div>
      </div>

      <figure className={styles.languageSpectrumFigure} aria-label="Language distribution pie chart">
        <div className={styles.eqStage}>
          <motion.div
            key={active.name}
            className={styles.spectrumReadout}
            data-language-center
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.28, ease: ARRIVAL }}
          >
            <strong style={{ color: activeColor }}>{formatPercent(active.percent)}</strong>
            <span>{active.name}</span>
          </motion.div>

          <div className={styles.eqColumns} role="presentation">
            {entries.map(({ name, percent }, index) => {
              const color = LANGUAGE_COLORS[index % LANGUAGE_COLORS.length];
              const isSelected = index === activeIndex;
              const ratio = Math.max(0.14, Math.min(1, percent / Math.max(1, entries[0].percent)));
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={`${name} ${formatPercent(percent)}`}
                  className={styles.eqColBtn}
                  data-selected={isSelected}
                  onClick={() => setSelectedIndex(index)}
                >
                  <span className={styles.eqColPct} style={{ color: isSelected ? color : "var(--soft)" }}>
                    {formatPercent(percent)}
                  </span>
                  <span className={styles.eqTrack}>
                    <motion.span
                      className={styles.eqFill}
                      style={{
                        height: `${Math.round(ratio * 100)}%`,
                        borderTopColor: color,
                        background: `linear-gradient(180deg, color-mix(in srgb, ${color} ${isSelected ? "42%" : "22%"}, transparent) 0%, color-mix(in srgb, ${color} 4%, transparent) 100%)`,
                      }}
                      initial={reduced ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: reduced ? 0 : 0.65, delay: reduced ? 0 : index * 0.05, ease: ARRIVAL }}
                    />
                  </span>
                  <span className={styles.eqColName}>{name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="sr-only" aria-hidden="true">
          <div className={styles.languageRing} data-language-ring style={{ "--pie-angle": "360deg" }}>
            {slices.map((style, index) => (
              <span key={entries[index].name} className={styles.languageSlice} data-language-slice
                data-selected={index === activeIndex && entries.length > 1} style={style} />
            ))}
          </div>
        </div>

        <ul className={styles.languagePills} aria-label={label} role="list">
          {entries.map(({ name, percent }, index) => {
            const color = LANGUAGE_COLORS[index % LANGUAGE_COLORS.length];
            const isSelected = index === activeIndex;
            return (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedIndex(index)}
                  style={isSelected ? { borderColor: color, background: `color-mix(in srgb, ${color} 12%, transparent)` } : undefined}
                >
                  <span className={styles.languageSwatch} style={{ backgroundColor: color }} aria-hidden="true" />
                  <span>{name}</span>
                  <strong style={{ color }}>{formatPercent(percent)}</strong>
                </button>
              </li>
            );
          })}
        </ul>
      </figure>
    </div>
  );
}

const ARCHETYPE_ACCENTS = ["#d9f875", "#a1a2f7", "#ff785c", "#f5ce6b"];
const ARCHETYPE_ICONS = [Terminal, GitMerge, Sparkles, Flame];

function ArchetypeReveal({ archetype: { title, proof, tagline }, index = 0, reduced }) {
  const accent = ARCHETYPE_ACCENTS[index % ARCHETYPE_ACCENTS.length];
  const Icon = ARCHETYPE_ICONS[index % ARCHETYPE_ICONS.length];
  return (
    <li className={styles.badgeItem}>
      <SpotlightCard
        className={styles.dossierRow}
        theme="dark"
        spotlightColor={accent}
        intensity={0.14}
        borderGlow={0.28}
        flare={false}
        grain={0.05}
      >
        <span className={styles.dossierIndex} style={{ color: accent }} aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className={styles.dossierBody}>
          <div className={styles.dossierHead}>
            <h4>{title}</h4>
            {tagline && (
              <span className={styles.dossierTag}>
                <ShinyText text={tagline} color={accent} shineColor="#ffffff" speed={1.5} trigger="view" disabled={Boolean(reduced)} />
              </span>
            )}
          </div>
          <p className={styles.caption}>{proof}</p>
        </div>
      </SpotlightCard>
    </li>
  );
}

function introArtUri(yearLabel) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="820" viewBox="0 0 640 820">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#192014"/>
        <stop offset="55%" stop-color="#12141a"/>
        <stop offset="100%" stop-color="#181224"/>
      </linearGradient>
      <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#d9f875"/>
        <stop offset="50%" stop-color="#a1a2f7"/>
        <stop offset="100%" stop-color="#ff785c"/>
      </linearGradient>
    </defs>
    <rect width="640" height="820" rx="28" fill="url(#bg)"/>
    <circle cx="460" cy="210" r="190" fill="none" stroke="#d9f875" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="460" cy="210" r="126" fill="none" stroke="#a1a2f7" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="10 10"/>
    <polygon points="150,480 280,350 410,480 280,610" fill="none" stroke="url(#foil)" stroke-width="2.5" stroke-opacity="0.65"/>
    <rect x="64" y="64" width="136" height="36" rx="18" fill="#d9f875"/>
    <text x="132" y="88" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#121212">EDITION</text>
    <text x="64" y="690" font-family="sans-serif" font-size="84" font-weight="800" fill="#ffffff">${yearLabel}</text>
    <text x="64" y="742" font-family="sans-serif" font-size="24" fill="#b3b3b3">Year in public code</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function StatHeadlineText({ scene, reduced }) {
  if (reduced) return scene.id === "weekday" ? scene.text.replace(/^Busiest day\s+/i, "Busiest day\n") : scene.text;
  const ch = scene.chapter;
  if (ch === "activity" || ch === "season") {
    return <SplitText key={scene.id} text={scene.text} splitType="words" effect="rise" trigger="load" delay={30} duration={0.55} textAlign="inherit" tag="span" />;
  }
  if (ch === "projects" || ch === "launches") {
    return <GradientText key={scene.id} colors={["#ffffff", "#d9f875", "#a1a2f7"]} animationSpeed={6}>{scene.text}</GradientText>;
  }
  if (ch === "languages") {
    return <ShinyText key={scene.id} text={scene.text} color="#ffffff" shineColor="#d9f875" speed={1.4} trigger="view" />;
  }
  if (ch === "achievements" || ch === "care") {
    const text = scene.id === "weekday" ? scene.text.replace(/^Busiest day\s+/i, "Busiest day\n") : scene.text;
    return <FoldText key={scene.id} text={text} splitBy="word" trigger="mount" duration={0.48} stagger={0.04} fontSize="inherit" />;
  }
  return (
    <BlurText
      key={scene.id}
      text={scene.text}
      animateBy="words"
      direction="bottom"
      effect="blur"
      trigger="load"
      delay={25}
      stepDuration={0.2}
    />
  );
}

function makeArchetypeArt(title, tagline, proof, accent, index) {
  const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const num = String(index + 1).padStart(2, "0");
  const secondary = ["#a1a2f7", "#ff785c", "#f5ce6b", "#d9f875"][index % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="840" viewBox="0 0 680 840">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#171b24"/>
        <stop offset="52%" stop-color="#101218"/>
        <stop offset="100%" stop-color="#161220"/>
      </linearGradient>
      <radialGradient id="rg1" cx="0.82" cy="0.18" r="0.65">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
        <stop offset="60%" stop-color="${secondary}" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#101218" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="rg2" cx="0.15" cy="0.85" r="0.55">
        <stop offset="0%" stop-color="${secondary}" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#101218" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.14"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0.18"/>
      </linearGradient>
      <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse">
        <path d="M 44 0 L 0 0 0 44" fill="none" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="680" height="840" rx="28" fill="url(#g)"/>
    <rect width="680" height="840" rx="28" fill="url(#grid)"/>
    <rect width="680" height="840" rx="28" fill="url(#rg1)"/>
    <rect width="680" height="840" rx="28" fill="url(#rg2)"/>
    <rect x="1.5" y="1.5" width="677" height="837" rx="27" fill="none" stroke="url(#sheen)" stroke-width="2"/>
    <circle cx="510" cy="195" r="155" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5"/>
    <circle cx="510" cy="195" r="102" fill="none" stroke="${secondary}" stroke-opacity="0.24" stroke-width="1.5" stroke-dasharray="8 8"/>
    <polygon points="510,125 580,195 510,265 440,195" fill="none" stroke="${accent}" stroke-opacity="0.4" stroke-width="1.5"/>
    <line x1="48" y1="455" x2="632" y2="455" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/>
    <rect x="48" y="48" width="84" height="38" rx="19" fill="${accent}"/>
    <text x="90" y="73" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="800" fill="#121212">${num}</text>
    <text x="48" y="528" font-family="sans-serif" font-size="44" font-weight="800" fill="#ffffff">${esc(title)}</text>
    <text x="48" y="580" font-family="sans-serif" font-size="24" font-weight="700" fill="${accent}">${esc(tagline)}</text>
    <foreignObject x="48" y="616" width="584" height="164">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font-family:sans-serif;font-size:28px;line-height:1.35;color:#d4d4d8;">${esc(proof)}</div>
    </foreignObject>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function WrapStats({ scene, reduced }) {
  const isIntro = scene.id === "intro";
  const yearMatch = /\b(20\d{2})\b/.exec(scene.text ?? "");
  const yearLabel = yearMatch ? yearMatch[1] : "2026";

  if (isIntro) {
    return (
      <div className={`${styles.statScene} ${styles.introGrid}`} data-stat={scene.id}>
        <div className={styles.introCopy}>
          <div className={styles.introShapes} aria-hidden="true">
            <span className={styles.introPill} />
            <span className={styles.introRing} />
            <span className={styles.introDiamond} />
          </div>
          <h3 className={styles.statHeadline}>
            <StatHeadlineText scene={scene} reduced={reduced} />
          </h3>
        </div>
        <div className={styles.introStage} aria-hidden="true">
          <HoloCard
            image={introArtUri(yearLabel)}
            alt=""
            preset="bursts"
            width={280}
            intensity={0.78}
            glare={0.5}
            idle={!reduced}
          />
        </div>
      </div>
    );
  }

  if (scene.avatarUrl) {
    const archetypes = scene.archetypes ?? [];
    const depthItems = archetypes.map((archetype, idx) => ({
      image: makeArchetypeArt(
        archetype.title,
        archetype.tagline ?? "2026 Archetype",
        archetype.proof ?? "",
        ARCHETYPE_ACCENTS[idx % ARCHETYPE_ACCENTS.length],
        idx,
      ),
      title: archetype.title,
      subtitle: archetype.tagline ?? "",
      alt: archetype.title,
    }));

    return (
      <div className={`${styles.statScene} ${styles.profileShowcase}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.profileThree}>
            <div className={styles.profileLeftCol}>
              <div className={styles.profileCardWrap}>
                <ProfileCard
                  avatarUrl={scene.avatarUrl}
                  name={scene.text.replace(/^Let’s go,\s*/i, "").replace(/!$/, "")}
                  title="2026 GitHub Wrap"
                  showUserInfo={false}
                  enableTilt={!reduced}
                  holo={0.65}
                  glare={0.4}
                  radius={20}
                />
              </div>
              <img className={styles.profileAvatarSr} src={scene.avatarUrl} width="160" height="160" alt="" referrerPolicy="no-referrer" />
              <h3 className={styles.statHeadline}>
                {/^Let’s go,\s+/i.test(scene.text) ? (
                  <>
                    <span className={styles.headlineLine}>Let’s go,</span>
                    <span className={styles.headlineLine}>
                      <ShinyText
                        text={scene.text.replace(/^Let’s go,\s+/i, "")}
                        color="#ffffff"
                        shineColor="#d9f875"
                        speed={1.4}
                        trigger="view"
                        disabled={Boolean(reduced)}
                      />
                    </span>
                  </>
                ) : (
                  <StatHeadlineText scene={scene} reduced={reduced} />
                )}
              </h3>
            </div>

            {depthItems.length > 0 && (
              <div className={styles.profileRightDepth}>
                <DepthCarousel
                  items={depthItems}
                  cardWidth={340}
                  cardHeight={430}
                  radius={22}
                  depth={180}
                  spread={82}
                  tilt={18}
                  visibleCards={4}
                  showControls
                  loop
                />
              </div>
            )}
          </div>
        </FadeContent>

        {scene.archetypes && (
          <ul className="sr-only" aria-label="Developer archetypes" role="list">
            {scene.archetypes.map((archetype, idx) => (
              <ArchetypeReveal key={archetype.title} archetype={archetype} index={idx} reduced={reduced} />
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (scene.id === "streak") {
    const streakDays = scene.metric?.value ?? 0;
    const tickCount = Math.min(48, Math.max(12, streakDays));
    const [startDate, endDate] = (scene.caption ?? "").split(/\s*[–-]\s*/);
    return (
      <div className={`${styles.statScene} ${styles.streakPoster}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.streakStageBand}>
            {startDate && (
              <div className={styles.streakAnchor}>
                <span className={styles.streakAnchorLabel}>Started</span>
                <strong>{startDate}</strong>
                <span className={styles.streakAnchorRule} aria-hidden="true" />
              </div>
            )}

            <div className={styles.streakCenterOrbit}>
              {!reduced && (
                <div className={styles.streakRingText} aria-hidden="true">
                  <CircularText
                    text="UNBROKEN RUN • DAILY COMMITS • "
                    spinDuration={26}
                    onHover="speedUp"
                    size={330}
                    fontSize={12}
                    fontWeight={700}
                    letterSpacing={2}
                    color="rgba(217, 248, 117, 0.34)"
                  />
                </div>
              )}
              <div className={styles.streakHeroNum} aria-hidden="true">
                <DepthText
                  text={String(streakDays)}
                  layers={22}
                  depth={3}
                  faceColor="#d9f875"
                  depthColor="#3b491c"
                  gradientDepth
                  tilt={9}
                  pointerTracking={!reduced}
                  autoOrbit={!reduced}
                  orbitSpeed={0.3}
                  hoverPush={14}
                />
              </div>
              <span className="sr-only">{streakDays.toLocaleString()}</span>
              {scene.metric && <p className={styles.streakUnit}>{scene.metric.label}</p>}
            </div>

            {endDate && (
              <div className={`${styles.streakAnchor} ${styles.streakAnchorRight}`}>
                <span className={styles.streakAnchorRule} aria-hidden="true" />
                <span className={styles.streakAnchorLabel}>Ended</span>
                <strong>{endDate}</strong>
              </div>
            )}
          </div>

          {scene.caption && <p className="sr-only">{scene.caption}</p>}

          <div className={styles.streakRuler} aria-hidden="true">
            {Array.from({ length: tickCount }, (_, i) => (
              <motion.span
                key={i}
                className={styles.streakTick}
                initial={reduced ? false : { scaleY: 0.2, opacity: 0.2 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.1 + i * 0.012, ease: ARRIVAL }}
              />
            ))}
          </div>

          <h3 className={styles.streakTitle}>
            <GradientText colors={["#ffffff", "#d9f875", "#a1a2f7"]} animationSpeed={5}>
              <SplitText
                key={scene.id}
                text={scene.text}
                splitType="words"
                effect="rise"
                trigger="load"
                delay={35}
                duration={0.55}
                textAlign="center"
                tag="span"
              />
            </GradientText>
          </h3>
        </FadeContent>
      </div>
    );
  }

  if (scene.id === "contributions") {
    const total = scene.metric?.value ?? 0;
    const cells = Array.from({ length: 112 }, (_, idx) => ((idx * 19 + total) % 5));
    return (
      <div className={`${styles.statScene} ${styles.contribStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.contribGrid}>
            <div className={styles.contribLeft}>
              <h3 className={styles.statHeadline}>
                <StatHeadlineText scene={scene} reduced={reduced} />
              </h3>
              <div className={styles.contribNumber}>
                <strong><Count value={total} reduced={reduced} /></strong>
                <p className={styles.contribLabel}>
                  <DecryptedText
                    text={scene.metric?.label ?? "GitHub contributions"}
                    animateOn="view"
                    effect="scramble"
                    speed={32}
                    maxIterations={6}
                  />
                </p>
              </div>
            </div>

            <div className={styles.contribRight} aria-hidden="true">
              <PixelCard
                className={styles.contribPixelCard}
                colors="#7ee0cd,#d9f875,#a1a2f7"
                pixelSize={4}
                gap={7}
                speed={42}
                trigger="hover"
              >
                <div className={styles.contribCardInner}>
                  <div className={styles.contribCardHead}>
                    <span>Contribution rhythm</span>
                    <span>52 weeks</span>
                  </div>
                  <div className={styles.contribMatrix}>
                    {cells.map((level, idx) => (
                      <motion.span
                        key={idx}
                        className={styles.contribCell}
                        data-level={level}
                        initial={reduced ? false : { opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: reduced ? 0 : 0.28, delay: reduced ? 0 : 0.06 + (idx % 16) * 0.015, ease: ARRIVAL }}
                      />
                    ))}
                  </div>
                  <div className={styles.contribLegend}>
                    <span>Less</span>
                    {[0, 1, 2, 3, 4].map((lvl) => (
                      <i key={lvl} className={styles.contribCell} data-level={lvl} />
                    ))}
                    <span>More</span>
                  </div>
                </div>
              </PixelCard>
            </div>
          </div>
        </FadeContent>
      </div>
    );
  }

  if (scene.id === "month") {
    const peakMonths = (scene.highlight ?? "").split(/\s*·\s*/).filter(Boolean);
    const boardText = (peakMonths.length ? peakMonths.join(" / ") : "—").toUpperCase();
    const flapSize = boardText.length > 10 ? 52 : 82;
    const monthCounts = Array.isArray(scene.months) && scene.months.length === 12 ? scene.months : null;
    const maxMonth = monthCounts ? Math.max(...monthCounts, 1) : 1;

    return (
      <div className={`${styles.statScene} ${styles.monthStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.monthInner}>
            <span className={styles.monthPeakBadge}>
              <ShinyText text="Peak month" color="#78e5d8" shineColor="#ffffff" speed={1.4} trigger="view" disabled={Boolean(reduced)} />
            </span>
            {scene.highlight && <p className="sr-only">{scene.highlight}</p>}
            <div className={styles.monthFlapWrap} aria-hidden="true"
              style={{ "--flap-n": Math.max(7, boardText.length), "--flap-max": `${flapSize}px` }}>
              <SplitFlapText
                text={boardText}
                charset="alpha"
                flipsPerChar={6}
                flipDuration={0.1}
                stagger={0.05}
                loop={false}
                intro={!reduced}
                align="center"
                padTo={Math.max(7, boardText.length)}
                tileColor="#121720"
                textColor="#78e5d8"
                tileRadius={14}
                gap={10}
                fontSize={flapSize}
                tileStyle="board"
              />
            </div>

            <div className={styles.monthStrip} aria-hidden="true">
              {Array.from({ length: 12 }, (_, idx) => {
                const full = MONTH_LONG.format(Date.UTC(2000, idx, 1));
                const short = MONTH_SHORT.format(Date.UTC(2000, idx, 1));
                const active = peakMonths.includes(full);
                const count = monthCounts ? monthCounts[idx] : 0;
                const barHeight = monthCounts
                  ? `${Math.max(12, Math.round((count / maxMonth) * 88))}px`
                  : active ? "56px" : "16px";
                return (
                  <div key={short} className={styles.monthPip} data-active={active || undefined}>
                    <span className={styles.monthPipBar} style={{ height: barHeight }} />
                    <span className={styles.monthPipLabel}>{short}</span>
                  </div>
                );
              })}
            </div>

            <div className={styles.monthFooter}>
              <h3 className={styles.statHeadline}>
                <StatHeadlineText scene={scene} reduced={reduced} />
              </h3>
              {scene.metric && (
                <div className={styles.monthMetric}>
                  <Counter
                    value={scene.metric.value}
                    intro={!reduced}
                    fontSize={72}
                    fontWeight={800}
                    textColor="#78e5d8"
                    fade={0.18}
                    duration={0.8}
                    bounce={0.2}
                  />
                  <span className={styles.monthMetricLabel}>
                    <DecryptedText
                      text={scene.metric.label}
                      animateOn="view"
                      effect="scramble"
                      speed={30}
                      maxIterations={6}
                    />
                  </span>
                </div>
              )}
              {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
            </div>
          </div>
        </FadeContent>
      </div>
    );
  }

  if (scene.id === "weekday") {
    const peakNames = new Set((scene.highlight ?? "").split(/\s*·\s*/).filter(Boolean));
    const peakIndex = Math.max(0, WEEKDAY_FULL.findIndex((day) => peakNames.has(day)));
    return (
      <div className={`${styles.statScene} ${styles.weekdayStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.weekdayWheelLayout}>
            <div className={styles.weekdayWheelBox} aria-hidden="true">
              <OptionWheel
                items={WEEKDAY_FULL}
                defaultSelected={peakIndex}
                activeColor="#d9f875"
                textColor="#71717a"
                side="left"
                fontSize={2.4}
                spacing={1.55}
                curve={1.1}
                tilt={8}
                blur={1.2}
                fade={0.3}
                inset={28}
                draggable={false}
                interactive={false}
                loop
              />
            </div>

            <div className={styles.weekdayFocalCol}>
              <span className={styles.weekdayPeakBadge}>
                <ShinyText text="Peak weekday" color="#d9f875" shineColor="#ffffff" speed={1.4} trigger="view" disabled={Boolean(reduced)} />
              </span>
              {scene.highlight && <p className="sr-only">{scene.highlight}</p>}
              {scene.metric && (
                <div className={styles.weekdayDepthMetric}>
                  <div className={styles.weekdayDepthNum} aria-hidden="true">
                    <DepthText
                      text={String(scene.metric.value)}
                      layers={20}
                      depth={2.6}
                      faceColor="#d9f875"
                      depthColor="#3b491c"
                      gradientDepth
                      tilt={8}
                      pointerTracking={!reduced}
                      autoOrbit={!reduced}
                      orbitSpeed={0.28}
                      hoverPush={12}
                      fontSize="inherit"
                    />
                  </div>
                  <span className="sr-only">{scene.metric.value.toLocaleString()}</span>
                  <span className={styles.weekdayCountLabel}>
                    <DecryptedText
                      text={scene.metric.label}
                      animateOn="view"
                      effect="scramble"
                      speed={30}
                      maxIterations={6}
                    />
                  </span>
                </div>
              )}
              <h3 className={styles.statHeadline}>
                <StatHeadlineText scene={scene} reduced={reduced} />
              </h3>
              {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
            </div>
          </div>
        </FadeContent>
      </div>
    );
  }

  if (scene.id === "stars") {
    const count = scene.metric?.value ?? 0;

    return (
      <div className={`${styles.statScene} ${styles.starsStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <div className={styles.starsSplit}>
            <div className={styles.starsCopy}>
              <span className={styles.starsBadge}>
                <Star size={14} strokeWidth={2.4} aria-hidden="true" />
                <ShinyText
                  text="Public repos"
                  color="#ff8c6b"
                  shineColor="#ffffff"
                  speed={1.5}
                  trigger="view"
                  disabled={Boolean(reduced)}
                />
              </span>
              <h3 className={styles.statHeadline}>
                {reduced ? (
                  scene.text
                ) : (
                  <GradientText colors={["#ffffff", "#ff8c6b", "#f5ce6b", "#ffffff"]} animationSpeed={6}>
                    {scene.text}
                  </GradientText>
                )}
              </h3>
              <span className={styles.starsRule} aria-hidden="true" />
              {scene.caption && (
                <p className={styles.caption}>
                  <DecryptedText
                    text={scene.caption}
                    animateOn="view"
                    effect="scramble"
                    speed={26}
                    maxIterations={5}
                  />
                </p>
              )}
            </div>

            <div className={styles.starsOrbitStage}>
              <div className={styles.starsOrbLayer} aria-hidden="true">
                <Orb
                  colors={["#ff8c6b", "#f5ce6b", "#a1a2f7"]}
                  backgroundColor="#000000"
                  size={1.08}
                  glow={1.35}
                  bleed={1.2}
                  wobble={0.9}
                  highlight={1.15}
                  speed={reduced ? 0 : 0.85}
                  hoverIntensity={1.1}
                  rotateOnHover={!reduced}
                  followCursor={!reduced}
                  clickPulse={!reduced}
                  intro={!reduced}
                />
              </div>
              <div className={styles.starsCenterMetric}>
                <div className={styles.starsDepthNum} aria-hidden="true">
                  <DepthText
                    text={count.toLocaleString()}
                    layers={22}
                    depth={3}
                    faceColor="#ff8c6b"
                    depthColor="#4a1d14"
                    gradientDepth
                    tilt={9}
                    fontSize="clamp(4.5rem, 9.5vw, 8rem)"
                    pointerTracking={!reduced}
                    autoOrbit={!reduced}
                    orbitSpeed={0.3}
                    hoverPush={14}
                  />
                </div>
                <span className="sr-only">{count.toLocaleString()}</span>
                <span className={styles.starsLabel}>
                  <ShinyText
                    text={scene.metric?.label ?? "Stars"}
                    color="#f5ce6b"
                    shineColor="#ffffff"
                    speed={1.4}
                    trigger="view"
                    disabled={Boolean(reduced)}
                  />
                </span>
              </div>
            </div>
          </div>
        </FadeContent>
      </div>
    );
  }

  if (scene.id === "stats-year-activity") {
    return (
      <div className={`${styles.statScene} ${styles.activityStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <YearActivityExplorer scene={scene} reduced={reduced} />
        </FadeContent>
      </div>
    );
  }

  const hasSplitFocal = Boolean(scene.metric || scene.highlight) && !scene.months && !scene.languageShares && !scene.ranking;

  if (hasSplitFocal) {
    return (
      <div className={`${styles.statScene} ${styles.metricSplit}`} data-stat={scene.id}>
        <div className={styles.metricCopy}>
          <h3 className={styles.statHeadline}>
            <StatHeadlineText scene={scene} reduced={reduced} />
          </h3>
          {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
          {scene.facts?.length > 0 && (
            <dl className={styles.statFacts}>
              {scene.facts.map(([value, label]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd><Count value={value} reduced={reduced} /></dd>
                </div>
              ))}
            </dl>
          )}
          {scene.action && (
            <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
              {scene.action.label}
              <span className="sr-only"> opens in a new tab</span>
            </a>
          )}
        </div>
        <BorderGlow
          className={styles.metricMonolith}
          backgroundColor="var(--color-paper-2)"
          borderRadius={24}
          glowColor="83 90 72"
          glowIntensity={0.45}
          colors={["#d9f875", "#a1a2f7", "#ff785c"]}
          fillOpacity={0.14}
        >
          {scene.highlight && <p className={styles.statHighlight}>{scene.highlight}</p>}
          {scene.metric && (
            <div className={styles.metric}>
              <strong><Count value={scene.metric.value} reduced={reduced} /></strong>
              <span>{scene.metric.label}</span>
            </div>
          )}
        </BorderGlow>
      </div>
    );
  }

  if (scene.languageShares) {
    return (
      <div className={`${styles.statScene} ${styles.langStage}`} data-stat={scene.id}>
        <FadeContent trigger="mount" blur duration={0.55} delay={0.04}>
          <LanguagePie
            shares={scene.languageShares}
            label={scene.languageLabel ?? "Languages by share of code bytes"}
            headline={scene.text}
            caption={scene.caption}
            reduced={reduced}
          />
        </FadeContent>
      </div>
    );
  }

  return (
    <div className={styles.statScene} data-stat={scene.id}>
      <h3 className={styles.statHeadline}>
        <StatHeadlineText scene={scene} reduced={reduced} />
      </h3>
      {scene.highlight && <p className={styles.statHighlight}>{scene.highlight}</p>}
      {scene.archetypes && (
        <ul className={styles.archetypeGrid} aria-label="Developer archetypes" role="list">
          {scene.archetypes.map((archetype, idx) => (
            <ArchetypeReveal key={archetype.title} archetype={archetype} index={idx} reduced={reduced} />
          ))}
        </ul>
      )}
      {scene.metric && (
        <div className={styles.metric}>
          <strong>
            <Count value={scene.metric.value} reduced={reduced} />
          </strong>
          <span>{scene.metric.label}</span>
        </div>
      )}
      {scene.ranking?.length > 0 && (() => {
        const parsed = scene.ranking.map((item) => {
          const slash = item.name.indexOf("/");
          const owner = slash > 0 ? item.name.slice(0, slash) : "";
          const repo = slash > 0 ? item.name.slice(slash + 1) : item.name;
          const daysMatch = /(\d+)/.exec(item.detail ?? "");
          const days = daysMatch ? Number(daysMatch[1]) : 0;
          return { ...item, owner, repo, days };
        });
        const maxDays = Math.max(...parsed.map((p) => p.days), 1);
        const rankColors = ["#ff8c6b", "#f5ce6b", "#a1a2f7"];

        return (
          <ol
            className={`${styles.repoBento} ${parsed.length === 1 ? styles.repoBentoSingle : ""}`}
            aria-label={`Your Top ${parsed.length} Projects`}
          >
            {parsed.map((item, idx) => {
              const accent = rankColors[idx % rankColors.length];
              const ratio = Math.max(0.1, item.days / maxDays);
              const isHero = idx === 0;
              return (
                <li
                  key={item.name}
                  className={`${styles.repoBentoItem} ${isHero ? styles.repoBentoHero : ""}`}
                >
                  <SpotlightCard
                    className={styles.repoBentoCard}
                    spotlightColor={accent}
                    intensity={isHero ? 0.24 : 0.18}
                    spotlightSize={isHero ? 360 : 260}
                    shape="circle"
                    borderGlow={isHero ? 0.85 : 0.65}
                    theme="dark"
                  >
                    <div className={styles.repoBentoInner}>
                      <div className={styles.repoBentoTop}>
                        <span className={styles.repoBentoRank} style={{ color: accent }}>
                          {isHero && !reduced ? (
                            <ShinyText text={`#0${idx + 1}`} color={accent} shineColor="#ffffff" speed={1.5} trigger="view" />
                          ) : (
                            `#0${idx + 1}`
                          )}
                        </span>
                        <span className={styles.repoBentoDays}>
                          {item.days > 0 ? (
                            <>
                              <strong><Count value={item.days} reduced={reduced} /></strong>
                              <span>{item.days === 1 ? "active day" : "active days"}</span>
                            </>
                          ) : (
                            item.detail
                          )}
                        </span>
                      </div>

                      <div className={styles.repoBentoIdentity}>
                        {item.owner && <span className={styles.repoOwner}>{item.owner} /</span>}
                        <span className={styles.repoBentoName}>{item.repo}</span>
                      </div>

                      <span className={styles.repoBarTrack} aria-hidden="true">
                        <span
                          className={styles.repoBarFill}
                          style={{ transform: `scaleX(${ratio})`, backgroundColor: accent }}
                        />
                      </span>
                    </div>
                  </SpotlightCard>
                </li>
              );
            })}
          </ol>
        );
      })()}
      {scene.months?.length > 0 && <MonthChart months={scene.months} reduced={reduced} />}
      {scene.facts?.length > 0 && (
        <dl className={styles.statFacts}>
          {scene.facts.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Count value={value} reduced={reduced} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
      {scene.action && (
        <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
          {scene.action.label}
          <span className="sr-only"> opens in a new tab</span>
        </a>
      )}
    </div>
  );
}
