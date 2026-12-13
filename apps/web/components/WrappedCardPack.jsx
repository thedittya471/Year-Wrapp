"use client";

import { useRef, useState } from "react";
import { GitFork } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import Aurora from "./reactbits/Aurora.jsx";
import Beams from "./reactbits/Beams.jsx";
import GlareHover from "./reactbits/GlareHover.jsx";
import Grainient from "./reactbits/Grainient.jsx";
import styles from "./WrappedCardPack.module.css";

export default function WrappedCardPack({ cards }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const surface = useRef(null);
  const direction = useRef(0);
  const activeCard = cards[activeIndex];

  useGSAP(() => {
    if (!direction.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from("[data-sample-copy]", { opacity: 0, x: direction.current * 14, duration: .32, ease: "power3.out" });
    gsap.from("[data-sample-art]", { opacity: .72, scale: 1.05, duration: .45, ease: "power3.out" });
  }, { scope: surface, dependencies: [activeIndex], revertOnUpdate: true });

  function selectCard(index, step = Math.sign(index - activeIndex)) {
    direction.current = step;
    setActiveIndex(index);
  }

  return (
    <div className={styles.stage} ref={surface}>
      <GlareHover className={styles.sleeve} width="100%" borderRadius="var(--radius-card)"
        glareColor="var(--color-foil-ice)" glareOpacity={.34} glareAngle={-30} variant="sheen" rimGlint>
        <button
          type="button"
          className={styles.cardButton}
          onClick={() => selectCard((activeIndex + 1) % cards.length, 1)}
          aria-label={`Sample card ${activeIndex + 1} of ${cards.length}: ${activeCard.title}. Activate to show next card.`}
        >
          <span className={styles.artwork} aria-hidden="true">
            <span className={styles.shader} data-sample-art>
              {activeCard.id === "repeat-builder" ? (
                <Aurora colorStops={["#d9f875", "#6f9438", "#181b15"]} amplitude={0.8} blend={0.6} speed={0.55} intro={false} mouseInteraction={false} />
              ) : activeCard.id === "made-credits" ? (
                <Beams color="#a1a2f7" beamWidth={110} rotation={26} speed={0.6} glow={0.55} grain={0.22} intro={false} mouseInteraction={false} />
              ) : (
                <Grainient colors={["#141512", "#ff785c", "#f5ce6b"]} type="radial" speed={0.5} flow={0.7} silk={0.45} intro={false} interactive={false} />
              )}
            </span>
            <GitFork className={styles.mark} size={22} />
            <span className={styles.serial}>{activeCard.code} / {String(cards.length).padStart(2, "0")}</span>
          </span>
          <span className={styles.face} data-sample-copy>
            <span className={styles.handle}>{activeCard.handle}</span>
            <span className={styles.title}>{activeCard.title}</span>
            <span className={styles.stats}>
              <span className={styles.stat}>{activeCard.metricLabel}<strong>{activeCard.metricValue}</strong></span>
              <span className={styles.stat}>{activeCard.secondLabel}<strong>{activeCard.secondValue}</strong></span>
            </span>
          </span>
        </button>
      </GlareHover>

      <div className={styles.controls} role="group" aria-label="Preview sample wrap cards">
        {cards.map((card, index) => (
          <button key={card.id} type="button" className={styles.tab} aria-pressed={activeIndex === index} onClick={() => selectCard(index)}>
            {card.tab}
          </button>
        ))}
      </div>
    </div>
  );
}
