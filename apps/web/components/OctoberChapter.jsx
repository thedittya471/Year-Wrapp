import { motion } from "motion/react";
import BlurText from "./reactbits/BlurText.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import styles from "./StoryPlayer.module.css";

export const OCTOBER_CONTROLS = {
  invite: ["I’m listening", "Continue wrap"],
  dry: ["Show me", "What’s next?", "Continue wrap"],
  great: ["Show me", "Keep going", "Continue wrap"],
  roast: ["See what happened", "Keep going", "What’s next?", "Continue wrap"],
};
export const LAST_OCTOBER_BEAT = Object.fromEntries(
  Object.entries(OCTOBER_CONTROLS).map(([kind, labels]) => [kind, labels.length - 1])
);
const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

export function ProgramLinks({ programs }) {
  if (!programs?.length) return null;
  return (
    <ul className={styles.programLinks} aria-label="Open-source programs">
      {programs.map(({ label, url }) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer">
            {label}
            <span className="sr-only"> opens in a new tab</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function OctoberChapter({ scene, year, beat, reduced }) {
  const { kind, days, novemberDays } = scene.octoberRun;
  const october = kind !== "roast" || beat === 0;
  const closing = beat === LAST_OCTOBER_BEAT[kind];
  const firstWeekday = new Date(Date.UTC(year, october ? 9 : 10, 1)).getUTCDay();
  const lines = {
    invite: [scene.text, scene.caption],
    dry: ["Let’s check October.", scene.text, "Want a different October next time?"],
    great: ["October came through.", scene.text, scene.action ? "Take that energy upstream?" : "Keep that energy."],
    roast: ["Brooo, you were locked in that October.", "Then November happened.", scene.text, "Round two?"],
  }[kind];

  return (
    <div className={styles.octoberChapter} data-closing={closing}>
      <SpotlightCard
        className={styles.octoberCalendarCard}
        theme="dark"
        spotlightColor="#d9f875"
        intensity={0.18}
        borderGlow={0.68}
        grain={0.15}
      >
        <div className={styles.octoberCalendar} aria-hidden="true">
          <p className={styles.calendarMonth}>
            {october ? "October" : "November"} <span>{year}</span>
          </p>
          <div className={styles.calendarGrid}>
            {weekdays.map((label, index) => (
              <span key={index} className={styles.calendarWeekday}>
                {label}
              </span>
            ))}
            {Array.from({ length: 31 }, (_, index) => {
              const day = index + 1;
              const active = october && days.includes(day);
              const observed = kind !== "invite" && (october || day <= novemberDays);
              return (
                <span
                  key={day}
                  className={styles.calendarDay}
                  hidden={!october && day === 31}
                  data-active={active}
                  data-observed={observed}
                  style={{ "--day-delay": `${index * 16}ms`, gridColumnStart: day === 1 ? firstWeekday + 1 : undefined }}
                >
                  {day}
                </span>
              );
            })}
          </div>
        </div>
      </SpotlightCard>
      <div className={styles.octoberVoice}>
        <motion.div
          key={beat}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.26 }}
        >
          <h3 className={styles.octoberLine}>
            <BlurText
              key={`${kind}-${beat}`}
              text={lines[beat]}
              animateBy="words"
              direction="bottom"
              effect="blur"
              trigger="load"
              delay={25}
              stepDuration={0.2}
            />
          </h3>
          {beat === 0 && days.length > 0 && (
            <p className="sr-only">{days.length} observed active days in October.</p>
          )}
          {beat === 1 && days.length > 0 && (
            <p className={styles.octoberDetail}>
              <strong>{days.length} active days</strong> in October.
            </p>
          )}
          {kind === "dry" && beat === 1 && (
            <p className={styles.octoberDetail}>No public GitHub activity observed in October.</p>
          )}
          {kind === "roast" && beat === 2 && (
            <p className={styles.octoberDetail}>
              No upstream activity observed November 1–{novemberDays} (UTC).
            </p>
          )}
        </motion.div>
        {closing && <ProgramLinks programs={scene.programs} />}
        {closing && scene.action && (
          <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
            {scene.action.label}
            <span className="sr-only"> opens in a new tab</span>
          </a>
        )}
      </div>
    </div>
  );
}
