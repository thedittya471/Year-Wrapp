"use client";

import { useState } from "react";
import { GitFork } from "lucide-react";
import styles from "./WrappedCardPack.module.css";

export default function WrappedCardPack({ cards }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [flipCount, setFlipCount] = useState(0);
  const activeCard = cards[activeIndex];

  function selectCard(index) {
    setActiveIndex(index);
    setFlipCount((count) => count + 1);
  }

  function cycleCard() {
    setActiveIndex((index) => (index + 1) % cards.length);
    setFlipCount((count) => count + 1);
  }

  return (
    <div className={styles.stage}>
      <div className={styles.stack}>
        <div className={`${styles.layer} ${styles.layer4}`} aria-hidden="true" />
        <div className={`${styles.layer} ${styles.layer3}`} aria-hidden="true" />
        <div className={`${styles.layer} ${styles.layer2}`} aria-hidden="true" />

        <button
          type="button"
          className={styles.cardButton}
          data-flip={flipCount % 2 === 1 ? "odd" : "even"}
          onClick={cycleCard}
          aria-label={`Sample card ${activeIndex + 1} of ${cards.length}: ${activeCard.title}. Activate to show next card.`}
        >
          <span className={styles.card}>
            <span className={styles.sparkles} aria-hidden="true" />
            <span className={styles.face}>
              <span className={styles.portraitRing}>
                <span className={styles.portraitDisc}>
                  <span className={styles.monogram} aria-hidden="true">{activeCard.monogram}</span>
                  <span className={styles.handleTag}>{activeCard.handle}</span>
                </span>
              </span>

              <span className={styles.title}>{activeCard.title}</span>

              <span className={styles.rule} aria-hidden="true" />

              <span className={styles.stats}>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>{activeCard.metricLabel}</span>
                  <span className={styles.statValue}>{activeCard.metricValue}</span>
                </span>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>{activeCard.secondLabel}</span>
                  <span className={styles.statValue}>{activeCard.secondValue}</span>
                  {activeCard.badge && <span className={styles.statBadge}>{activeCard.badge}</span>}
                </span>
              </span>
            </span>

            <span className={styles.spine} aria-hidden="true">
              <span className={styles.spineTop}>
                <GitFork className={styles.spineIcon} />
                <span className={styles.spineBrand}>2026Wrapped</span>
              </span>
              <span className={styles.spineCurve} />
              <span className={styles.spineBottom}>
                <span className={styles.spineRole}>{activeCard.role}</span>
                <span className={styles.spineCode}>{activeCard.code}</span>
              </span>
            </span>
          </span>
        </button>
      </div>

      <p className={styles.hint}>Tap card to flip</p>

      <div className={styles.controls} role="group" aria-label="Preview sample wrap cards">
        {cards.map((card, index) => (
          <button
            key={card.id}
            type="button"
            className={styles.tab}
            aria-pressed={activeIndex === index}
            onClick={() => selectCard(index)}
          >
            {card.tab}
          </button>
        ))}
      </div>
    </div>
  );
}
