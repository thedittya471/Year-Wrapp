"use client";

import { useId, useRef } from "react";
import { contributionPeaks } from "../lib/story-slides.js";
import styles from "./StoryPlayer.module.css";

const number = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

function change(before, after) {
  if (before === 0) return after > 0 ? "New activity" : "—";
  return percent.format((after - before) / before);
}

export default function YearComparison({ wrap: { year, asOf, summary } }) {
  const dialog = useRef(null);
  const titleId = useId();
  const previous = summary.previousCalendar;
  const currentPeaks = contributionPeaks(summary);
  const previousPeaks = previous && contributionPeaks(previous);
  const period = asOf === `${year}-12-31` ? `Full ${year} calendar year`
    : asOf < `${year}-01-01` ? `${year} has just started` : `${year} through ${date.format(new Date(asOf))} (UTC)`;
  const metrics = previous && [
    ["Contributions", previous.contributions, summary.contributions],
    ["Longest streak (days)", previous.streak, summary.streak],
    ["Active days", previous.activeDays, summary.activeDays],
  ];

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
        You vs {year - 1}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} className={styles.comparison}
        onWheel={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}>
        <header className={styles.comparisonHeader}>
          <div>
            <h4 id={titleId}>You vs {year - 1}</h4>
            <p>Full {year - 1} calendar year · {period}</p>
          </div>
          <form method="dialog">
            <button type="submit">Close</button>
          </form>
        </header>
        {previous ? (
          <table>
            <thead>
              <tr><th scope="col">Activity</th><th scope="col">{year - 1}</th><th scope="col">{year}</th><th scope="col">Change</th></tr>
            </thead>
            <tbody>
              {metrics.map(([label, before, after]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{number.format(before)}</td>
                  <td>{number.format(after)}</td>
                  <td data-change={Math.sign(after - before)}>{change(before, after)}</td>
                </tr>
              ))}
              {[["Busiest month", "month"], ["Busiest weekday", "weekday"]].map(([label, key]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{previousPeaks[key].names.join(", ") || "—"}</td>
                  <td>{currentPeaks[key].names.join(", ") || "—"}</td>
                  <td>—</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>Public GitHub calendar data is unavailable for this comparison.</p>}
      </dialog>
    </>
  );
}
