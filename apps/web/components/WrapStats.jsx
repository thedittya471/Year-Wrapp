"use client";

import { useEffect, useState } from "react";
import { Award, Medal, MoonStar } from "lucide-react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import styles from "./StoryPlayer.module.css";

const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const ARRIVAL = [.16, 1, .3, 1];

function Count({ value, reduced, delay = 0 }) {
  const count = useMotionValue(reduced ? value : 0);
  const display = useTransform(count, (current) => Math.round(current).toLocaleString());
  useEffect(() => {
    if (reduced) { count.jump(value); return; }
    const animation = animate(count, value, { duration: .62, ease: ARRIVAL, delay });
    return () => animation.stop();
  }, [count, value, reduced, delay]);
  return <>
    <motion.span aria-hidden="true">{display}</motion.span>
    <span className="sr-only">{value.toLocaleString()}</span>
  </>;
}

function MonthChart({ months, peakDays, year, reduced }) {
  const peak = months.indexOf(peakDays);
  const [selected, setSelected] = useState(Math.max(0, peak));
  const month = MONTH_LONG.format(Date.UTC(year, selected, 1));
  const days = months[selected];
  const label = `${month}: ${days} active ${days === 1 ? "day" : "days"}`;
  return <div className={styles.monthStory}>
    <div className={styles.monthHeader}>
      <p className={styles.monthName}>{month}</p>
      <p className={styles.monthValue} aria-live="polite">
        <strong>{days}</strong> active {days === 1 ? "day" : "days"}
      </p>
    </div>
    <ol className={styles.monthChart} aria-label="Observed active days by month" role="list">
      {months.map((value, index) => {
        const date = Date.UTC(year, index, 1);
        const name = MONTH_LONG.format(date);
        const active = index === selected;
        const delay = index * .028;
        return <li key={index} data-selected={active} data-peak={value === peakDays}>
          <button type="button" className={styles.monthColumn} aria-label={`${name}: ${value} active ${value === 1 ? "day" : "days"}`}
            aria-pressed={active} tabIndex={-1} onClick={() => setSelected(index)}>
            <span className={styles.monthTrack} aria-hidden="true" style={{ "--month-height": `${100 * value / peakDays}%` }}>
              <motion.i className={styles.monthBar} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
                transition={{ duration: reduced ? 0 : .54, delay: reduced ? 0 : delay, ease: ARRIVAL }} />
              <motion.span className={styles.barValue} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : .26, delay: reduced ? 0 : delay + .23 }} >{value}</motion.span>
            </span>
            <span className={styles.monthLabel} aria-hidden="true">{MONTH_SHORT.format(date)}</span>
          </button>
        </li>;
      })}
    </ol>
    {months.length > 1 && <label className={styles.monthScrubber}>
      <span>Explore your months</span>
      <input type="range" min="0" max={months.length - 1} value={selected} aria-valuetext={label}
        onChange={(event) => setSelected(Number(event.target.value))} />
    </label>}
  </div>;
}

function Ranking({ ranking, reduced, projects }) {
  const max = Math.max(1, ranking[0].value);
  const top = ranking.slice(0, 3);
  const rest = ranking.slice(top.length);
  return <>
    <ol className={styles.podium} aria-label={projects ? "Repository podium" : "Language podium"} role="list">
      {top.map(({ name, detail, value }, index) => {
        const rank = ranking.findIndex((entry) => entry.value === value) + 1;
        const slash = projects ? name.indexOf("/") + 1 : 0;
        return <motion.li key={name} data-slot={index + 1}
          initial={reduced ? false : { opacity: .6, y: 13 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : .42, delay: reduced ? 0 : index === 0 ? .15 : 0, ease: ARRIVAL }}>
          <strong>{slash > 0 && <small>{name.slice(0, slash)}</small>}{name.slice(slash)}</strong><span>{detail}</span>
          <div className={styles.podiumStep} style={{ "--share-of-lead": value / max }}>
            <span className="sr-only">Rank </span>{String(rank).padStart(2, "0")}
          </div>
        </motion.li>;
      })}
    </ol>
    {rest.length > 0 && <ol className={styles.ranking} start={top.length + 1} aria-label={projects ? "Additional repositories" : "Additional languages"} role="list">
      {rest.map(({ name, detail, value }, index) => {
        const rank = ranking.findIndex((entry) => entry.value === value) + 1;
        return <motion.li key={name}
          initial={reduced ? false : { opacity: .6, y: 9 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : .32, delay: reduced ? 0 : index * .055, ease: ARRIVAL }}>
          <span className={styles.rankNumber} aria-label={`Rank ${rank}`}>{String(rank).padStart(2, "0")}</span>
          <div className={styles.rankBody}>
            <div><strong>{name}</strong><span>{detail}</span></div>
            <span className={styles.rankTrack} aria-hidden="true">
              <motion.i style={{ width: `${100 * value / max}%` }} initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }} transition={{ duration: reduced ? 0 : .6, delay: reduced ? 0 : index * .055, ease: ARRIVAL }} />
            </span>
          </div>
        </motion.li>;
      })}
    </ol>}
  </>;
}

const badgeIcons = { main: Award, bonus: MoonStar, tier: Medal };

function BadgeReveal({ title, badge, reduced }) {
  const Icon = badgeIcons[badge.kind];
  const metal = badge.kind === "tier" ? title.split(" ")[0].toLowerCase() : undefined;
  return <div className={styles.badgeReveal}>
    {badge.total > 1 && <p className={styles.badgeCount}>Badge {badge.number} of {badge.total}</p>}
    <motion.div className={styles.badgeMedal} data-kind={badge.kind} data-metal={metal} aria-hidden="true"
      initial={reduced ? false : { opacity: 0, scale: .78, rotate: -9 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: reduced ? 0 : .52, ease: ARRIVAL }}>
      <div className={styles.badgeFace}><Icon strokeWidth={1.6} /></div>
    </motion.div>
    <h3 className={styles.statHeadline}>{title}</h3>
    <p className={styles.caption}>{badge.proof}</p>
  </div>;
}

export default function WrapStats({ scene, reduced, year }) {
  if (scene.badge) return <BadgeReveal title={scene.text} badge={scene.badge} reduced={reduced} />;
  return <div className={styles.statScene} data-stat={scene.id}>
    <h3 className={styles.statHeadline}>{scene.text}</h3>
    {scene.metric && <div className={styles.metric}>
      <strong><Count value={scene.metric.value} reduced={reduced} /></strong>
      <span>{scene.metric.label}</span>
    </div>}
    {scene.months?.length > 0 && <MonthChart months={scene.months} peakDays={scene.peakDays} year={year} reduced={reduced} />}
    {scene.ranking?.length > 0 && <Ranking ranking={scene.ranking} reduced={reduced} projects={scene.chapter === "projects"} />}
    {scene.facts?.length > 0 && <dl className={styles.statFacts}>
      {scene.facts.map(([value, label], index) => <div key={label}>
        <dt>{label}</dt><dd><Count value={value} reduced={reduced} delay={index * .05} /></dd>
      </div>)}
    </dl>}
    {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
  </div>;
}
