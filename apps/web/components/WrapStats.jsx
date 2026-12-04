"use client";

import { Award, Medal, MoonStar } from "lucide-react";
import { motion } from "motion/react";
import BlurText from "./reactbits/BlurText.jsx";
import CardSwap from "./reactbits/CardSwap.jsx";
import CountUp from "./reactbits/CountUp.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import { formatPercent } from "../lib/story-slides.js";
import styles from "./StoryPlayer.module.css";

const ARRIVAL = [0.22, 1, 0.36, 1];
const MONTH_SHORT = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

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

function MonthChart({ months }) {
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
                <i style={{ height: `${(100 * days) / peak}%` }} />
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

const badgeIcons = { main: Award, bonus: MoonStar, tier: Medal };

function BadgeReveal({ badge: { title, kind, proof }, reduced }) {
  const Icon = badgeIcons[kind];
  const metal = kind === "tier" ? title.split(" ")[0].toLowerCase() : undefined;
  return (
    <li className={styles.badgeReveal}>
      <motion.div
        className={styles.badgeMedal}
        data-kind={kind}
        data-metal={metal}
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0, scale: 0.78, rotate: -9 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: reduced ? 0 : 0.52, ease: ARRIVAL }}
      >
        <div className={styles.badgeFace}>
          <Icon strokeWidth={1.6} />
        </div>
      </motion.div>
      <div>
        <h4>{title}</h4>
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
      {scene.languageShares && (
        scene.languageShares.length ? (
          <ul className={styles.languageShares} aria-label="Languages by share of code bytes" role="list">
            {scene.languageShares.map(({ name, percent }) => (
              <li key={name}>
                <span>{name}</span><span>{formatPercent(percent)}</span>
                <span className={styles.languageTrack} aria-hidden="true">
                  <i style={{ width: `${percent}%` }} />
                </span>
              </li>
            ))}
          </ul>
        ) : <p className={styles.caption}>GitHub reported no language data for these repositories.</p>
      )}
      {scene.badges && (
        <ul className={styles.badgeList} aria-label="Earned badges" role="list">
          {scene.badges.map((badge) => (
            <BadgeReveal key={badge.title} badge={badge} reduced={reduced} />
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
          packTitle={scene.chapter === "languages" ? `Your Top ${scene.ranking.length} Languages` : `Your Top ${scene.ranking.length} Projects`}
          itemLabel={scene.chapter === "languages" ? "TOP LANGUAGE" : "TOP PROJECT"}
          reduced={reduced}
        />
      )}
      {scene.months?.length > 0 && <MonthChart months={scene.months} />}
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
