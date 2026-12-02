import { useId } from "react";
import styles from "./LaunchArtwork.module.css";

const traces = Array.from({ length: 11 }, (_, index) => index);

export default function LaunchArtwork() {
  const foil = useId();

  return (
    <svg aria-hidden="true" className={styles.art} viewBox="0 0 760 480" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={foil} x1="0%" y1="82%" x2="95%" y2="12%">
          <stop offset="0%" className={styles.dark} />
          <stop offset="23%" className={styles.aqua} />
          <stop offset="40%" className={styles.light} />
          <stop offset="58%" className={styles.coral} />
          <stop offset="72%" className={styles.rose} />
          <stop offset="88%" className={styles.ice} />
          <stop offset="100%" className={styles.dark} />
        </linearGradient>
      </defs>
      <g className={styles.traces} fill="none" stroke={`url(#${foil})`}>
        {traces.map((index) => {
          const offset = index * 14;
          return (
            <path key={index} strokeWidth="7" strokeLinecap="round"
              d={`M ${82 + offset} 525 C ${180 + offset} 366 ${350 + offset} 452 ${398 + offset} 311
                S ${335 + offset} 129 ${435 + offset} 97 S ${621 + offset} 182 ${763 + offset} -28`} />
          );
        })}
        <path strokeWidth="2" d="M 322 482 C 400 403 502 452 602 344 S 631 157 739 110" />
        <circle cx="602" cy="344" r="8" className={styles.node} strokeWidth="2" />
        <circle cx="739" cy="110" r="5" className={styles.node} strokeWidth="2" />
      </g>
    </svg>
  );
}
