"use client";

import { Award } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import BlurText from "./reactbits/BlurText.jsx";
import CardSwap from "./reactbits/CardSwap.jsx";
import CountUp from "./reactbits/CountUp.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import { formatPercent } from "../lib/story-slides.js";
import styles from "./StoryPlayer.module.css";

const ARRIVAL = [0.22, 1, 0.36, 1];
const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const LANGUAGE_COLORS = ["#d9f875", "#ea91d6", "#9ea7ff", "#ffb477", "#7ee0cd", "#a4ad9d"];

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

function MonthChart({ months, reduced }) {
  const peak = Math.max(1, ...months);
  return (
    <SpotlightCard
      className={styles.monthCard}
      theme="dark"
      spotlightColor="#d9f875"
      intensity={0.18}
      borderGlow={0.65}
      grain={0.16}
    >
      <ol className={styles.monthChart} role="list" aria-label="Observed active days by month">
        {months.map((days, index) => {
          const date = Date.UTC(2000, index, 1);
          return (
            <li key={index} data-peak={days === peak}>
              <span className="sr-only">
                {MONTH_LONG.format(date)} {days} active {days === 1 ? "day" : "days"}
              </span>
              <span className={styles.monthTrack} aria-hidden="true">
                <motion.i
                  style={{ height: `${(100 * days) / peak}%` }}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: reduced ? 0 : .65, delay: reduced ? 0 : .38 + index * .045, ease: ARRIVAL }}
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

function LanguagePie({ shares, label, reduced }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const entries = shares.filter(({ percent }) => percent > 0);
  if (!entries.length) return <p className={styles.caption}>GitHub reported no language data for these repositories.</p>;

  const activeIndex = entries[selectedIndex] ? selectedIndex : 0;
  const active = entries[activeIndex];
  const total = entries.reduce((sum, { percent }) => sum + percent, 0);
  let angle = 0;
  const slices = entries.map(({ percent }, index) => {
    const start = angle;
    angle = index === entries.length - 1 ? 360 : angle + 360 * percent / total;
    const span = angle - start;
    const gap = entries.length > 1 ? Math.min(3, span / 5) : 0;
    const middle = (start + span / 2) * Math.PI / 180;
    return {
      "--slice-color": LANGUAGE_COLORS[index],
      "--slice-start": `${start + gap / 2}deg`,
      "--slice-span": `${span - gap}deg`,
      "--slice-x": `${7 * Math.sin(middle)}px`,
      "--slice-y": `${-7 * Math.cos(middle)}px`,
    };
  });
  return (
    <figure className={styles.languageFigure} aria-label="Language distribution pie chart">
      <div className={styles.languagePie} aria-hidden="true">
        <motion.div className={styles.languageRing} data-language-ring
          initial={reduced ? false : { "--pie-angle": "0deg" }}
          animate={{ "--pie-angle": "360deg" }}
          transition={{ duration: reduced ? 0 : .95, ease: ARRIVAL }}>
          {slices.map((style, index) => (
            <span key={entries[index].name} className={styles.languageSlice} data-language-slice
              data-selected={index === activeIndex && entries.length > 1} style={style} />
          ))}
        </motion.div>
        <div className={styles.languageCenter} data-language-center>
          <strong style={{ color: LANGUAGE_COLORS[activeIndex] }}>{formatPercent(active.percent)}</strong>
          <span>{active.name}</span>
        </div>
      </div>
      <ul className={styles.languageShares} aria-label={label} role="list">
        {entries.map(({ name, percent }, index) => (
          <li key={name}>
            <button type="button" aria-pressed={index === activeIndex} onClick={() => setSelectedIndex(index)}>
              <span className={styles.languageSwatch} style={{ backgroundColor: LANGUAGE_COLORS[index] }} aria-hidden="true" />
              <span>{name}</span><span>{formatPercent(percent)}</span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function ArchetypeReveal({ archetype: { title, proof, tagline }, reduced }) {
  return (
    <li className={styles.badgeReveal}>
      <motion.div
        className={styles.badgeMedal}
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0, scale: 0.78, rotate: -9 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: reduced ? 0 : 0.52, ease: ARRIVAL }}
      >
        <div className={styles.badgeFace}>
          <Award strokeWidth={1.6} />
        </div>
      </motion.div>
      <div>
        <h4>{title}</h4>
        {tagline && <p className={styles.caption}><strong>{tagline}</strong></p>}
        <p className={styles.caption}>{proof}</p>
      </div>
    </li>
  );
}

export default function WrapStats({ scene, reduced }) {
  return (
    <div className={styles.statScene} data-stat={scene.id}>
      {scene.avatarUrl && (
        <img className={styles.profileAvatar} src={scene.avatarUrl} width="160" height="160" alt="" referrerPolicy="no-referrer" />
      )}
      <h3 className={styles.statHeadline}>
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
      </h3>
      {scene.highlight && <p className={styles.statHighlight}>{scene.highlight}</p>}
      {scene.languageShares && <LanguagePie shares={scene.languageShares} label={scene.languageLabel ?? "Languages by share of code bytes"} reduced={reduced} />}
      {scene.archetypes && (
        <ul className={styles.badgeList} aria-label="Developer archetypes" role="list">
          {scene.archetypes.map((archetype) => (
            <ArchetypeReveal key={archetype.title} archetype={archetype} reduced={reduced} />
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
      {scene.ranking?.length > 0 && (
        <CardSwap
          items={scene.ranking}
          packTitle={`Your Top ${scene.ranking.length} Projects`}
          itemLabel="TOP PROJECT"
          reduced={reduced}
        />
      )}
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
