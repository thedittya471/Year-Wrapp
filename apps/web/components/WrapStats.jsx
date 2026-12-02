"use client";

import { useEffect, useState } from "react";
import { Award, Medal, MoonStar } from "lucide-react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import styles from "./StoryPlayer.module.css";

const ARRIVAL = [.16, 1, .3, 1];
const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

function Count({ value, reduced }) {
  const count = useMotionValue(reduced ? value : 0);
  const display = useTransform(count, (current) => Math.round(current).toLocaleString());
  useEffect(() => {
    if (reduced) { count.jump(value); return; }
    const animation = animate(count, value, { duration: .62, ease: ARRIVAL });
    return () => animation.stop();
  }, [count, value, reduced]);
  return <>
    <motion.span aria-hidden="true">{display}</motion.span>
    <span className="sr-only">{value.toLocaleString()}</span>
  </>;
}

function Ranking({ ranking, reduced }) {
  const [index, setIndex] = useState(0);
  const current = ranking[index];
  const action = current ? (index + 1 < ranking.length ? "Show next card" : "Dismiss card") : "Replay stack";
  const buttonLabel = current ? `Rank ${index + 1}, ${current.name}, ${current.detail}. ${action}` : action;
  return <button type="button" className={styles.stack} aria-label={buttonLabel}
    onClick={() => setIndex((position) => position < ranking.length ? position + 1 : 0)}>
    {ranking.slice(index + 1).map(({ name }, depth) => <span key={name} className={styles.stackBack}
      aria-hidden="true" style={{ "--depth": depth + 1 }} />)}
    <AnimatePresence initial={false}>
      <motion.span key={current?.name ?? "replay"} className={styles.stackCard} aria-hidden="true"
        initial={reduced ? false : { opacity: .75, scale: .96 }} animate={{ opacity: 1, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, x: -48, rotate: -8, zIndex: 2 }}
        transition={{ duration: reduced ? 0 : .24, ease: ARRIVAL }}>
        {current && <>
          <span className={styles.stackRank}>Rank {index + 1} / {ranking.length}</span>
          <strong>{current.name}</strong>
          <span>{current.detail}</span>
        </>}
        <span className={styles.stackAction}>{action}</span>
      </motion.span>
    </AnimatePresence>
  </button>;
}

function MonthChart({ months }) {
  const peak = Math.max(1, ...months);
  return <ol className={styles.monthChart} role="list" aria-label="Observed active days by month">
    {months.map((days, index) => {
      const date = Date.UTC(2000, index, 1);
      return <li key={index} data-peak={days === peak}>
        <span className="sr-only">{MONTH_LONG.format(date)} {days} active {days === 1 ? "day" : "days"}</span>
        <span className={styles.monthTrack} aria-hidden="true">
          <i style={{ height: `${100 * days / peak}%` }} />
        </span>
        <span className={styles.monthLabel} aria-hidden="true">{MONTH_SHORT.format(date)}</span>
      </li>;
    })}
  </ol>;
}

const badgeIcons = { main: Award, bonus: MoonStar, tier: Medal };

function BadgeReveal({ badge: { title, kind, proof }, reduced }) {
  const Icon = badgeIcons[kind];
  const metal = kind === "tier" ? title.split(" ")[0].toLowerCase() : undefined;
  return <li className={styles.badgeReveal}>
    <motion.div className={styles.badgeMedal} data-kind={kind} data-metal={metal} aria-hidden="true"
      initial={reduced ? false : { opacity: 0, scale: .78, rotate: -9 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: reduced ? 0 : .52, ease: ARRIVAL }}>
      <div className={styles.badgeFace}><Icon strokeWidth={1.6} /></div>
    </motion.div>
    <div>
      <h4>{title}</h4>
      <p className={styles.caption}>{proof}</p>
    </div>
  </li>;
}

export default function WrapStats({ scene, reduced }) {
  return <div className={styles.statScene} data-stat={scene.id}>
    <h3 className={styles.statHeadline}>{scene.text}</h3>
    {scene.badges && <ul className={styles.badgeList} aria-label="Earned badges" role="list">
      {scene.badges.map((badge) => <BadgeReveal key={badge.title} badge={badge} reduced={reduced} />)}
    </ul>}
    {scene.metric && <div className={styles.metric}>
      <strong><Count value={scene.metric.value} reduced={reduced} /></strong>
      <span>{scene.metric.label}</span>
    </div>}
    {scene.ranking?.length > 0 && <Ranking ranking={scene.ranking} reduced={reduced} />}
    {scene.months?.length > 0 && <MonthChart months={scene.months} />}
    {scene.facts?.length > 0 && <dl className={styles.statFacts}>
      {scene.facts.map(([value, label]) => <div key={label}>
        <dt>{label}</dt><dd><Count value={value} reduced={reduced} /></dd>
      </div>)}
    </dl>}
    {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
    {scene.action && <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
      {scene.action.label}<span className="sr-only"> opens in a new tab</span>
    </a>}
  </div>;
}
