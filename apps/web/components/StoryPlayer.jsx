"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { storySlides } from "../lib/story-slides.js";
import { cardPalettes, styleStory } from "../lib/card-designs.js";
import { recapCards } from "./RecapCards.jsx";
import styles from "./StoryPlayer.module.css";

const CHAPTERS = {
  opening: "Departure", activity: "Distance covered", projects: "Project map",
  languages: "Field kit", crossing: "Crossing paths", milestone: "Milestone",
  ending: "The reveal", base: "Base camp",
  cadence: "Consistency", season: "Peak season", launches: "New projects", care: "Project care",
};

function ReceiptLink({ receipt, compact = false }) {
  return (
    <a href={receipt.url} target="_blank" rel="noopener noreferrer">
      {compact ? <span className="sr-only">{receipt.title} · </span> : receipt.title}
      <span>{compact ? receipt.date : ` (${receipt.date})`}</span>
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

function Metric({ metric, reduced }) {
  const count = useMotionValue(reduced ? metric.value : 0);
  const display = useTransform(count, (value) => Math.round(value).toLocaleString());
  useEffect(() => {
    if (reduced) { count.set(metric.value); return; }
    const animation = animate(count, metric.value, { duration: .78, ease: "easeOut" });
    return () => animation.stop();
  }, [count, metric.value, reduced]);
  return (
    <div className={styles.metric}>
      <strong aria-hidden="true"><motion.span>{display}</motion.span></strong>
      <span className="sr-only">{metric.value.toLocaleString()} </span>
      <span>{metric.label}</span>
    </div>
  );
}

function Ranking({ ranking, reduced }) {
  const max = Math.max(1, ...ranking.map(({ value }) => value));
  return (
    <ol className={styles.ranking}>
      {ranking.map(({ name, detail, value }, index) => (
        <motion.li key={name} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : .35, delay: reduced ? 0 : index * .065 }}>
          <span className={styles.rank}>{String(index + 1).padStart(2, "0")}</span>
          <div className={styles.rankInfo}><strong>{name}</strong><small>{detail}</small></div>
          <span className={styles.bar} aria-hidden="true">
            <motion.i initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: value / max }}
              transition={{ duration: reduced ? 0 : .62, delay: reduced ? 0 : index * .065 }} />
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

export default function StoryPlayer({ wrap, header }) {
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const stage = useRef(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const reduced = useReducedMotion();
  const slides = useMemo(() => styleStory(storySlides(wrap), wrap.username, wrap.year), [wrap]);
  const last = slides.length - 1;
  const scene = slides[index];
  const palette = cardPalettes[scene.palette];
  const Card = recapCards[scene.type];
  const [ground, ink, pop, flare, glow] = palette;
  const byId = new Map(wrap.receipts.map((receipt) => [receipt.id, receipt]));
  const evidence = scene.receiptIds.map((id) => byId.get(id)).filter(Boolean);
  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(last, i + 1));

  useEffect(() => {
    const onKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      setIndex((i) => Math.min(last, Math.max(0, i + step)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  useEffect(() => { stage.current?.scrollTo(0, 0); }, [index]);

  return (
    <section className={styles.player} style={{ "--ground": ground, "--ink": ink, "--pop": pop, "--flare": flare, "--glow": glow }} aria-label="Your year in scenes">
      <div className={styles.header}>{header}</div>
      <div className={styles.chapterBar}>
        <strong>{CHAPTERS[scene.chapter]}</strong><span>{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
      </div>
      <nav className={styles.progress} aria-label="Jump to a scene">
        <span className="sr-only" role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={slides.length}
          aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${slides.length}`} />
        {slides.map((slide, n) => (
          <button key={slide.id} type="button" aria-label={`Go to scene ${n + 1}`}
            aria-current={n === index ? "step" : undefined} disabled={last === 0}
            data-state={n === index ? "current" : n < index ? "done" : "todo"}
            onClick={() => setIndex(n)} />
        ))}
      </nav>

      <div ref={stage} className={styles.stage} aria-live="polite"
        onTouchStart={(event) => {
          touch.current = event.touches.length === 1 && !event.target.closest("a, button, select")
            ? [event.touches[0].clientX, event.touches[0].clientY] : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          if (!start || event.touches.length) return;
          const dx = event.changedTouches[0].clientX - start[0];
          const dy = event.changedTouches[0].clientY - start[1];
          if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
          if (dx < 0) next();
          else prev();
        }}>
        <div key={scene.id} className={styles.scene} data-chapter={scene.chapter}
          data-card-design={scene.type}>
          <div className={styles.backdrop} aria-hidden="true" />
          <motion.div className={styles.cardFrame}
            initial={reduced ? false : { y: 22 }} animate={{ y: 0 }}
            transition={reduced ? { duration: 0 } : { duration: .62, delay: .07, ease: [.16, 1, .3, 1] }}>
            <Card scene={scene} activity={wrap.activity} colors={palette} reduced={reduced}>
              <div className={styles.content}>
                <p className={styles.identity}>@{wrap.username} <span>{wrap.year}</span></p>
                {scene.date && <p className={styles.momentDate}>{scene.date}</p>}
                <h3 className={styles.headline}>{scene.text}</h3>
                {scene.metric && <Metric metric={scene.metric} reduced={reduced} />}
                {scene.ranking && <Ranking ranking={scene.ranking} reduced={reduced} />}
                {scene.facts?.length > 0 && <dl className={styles.facts}>
                  {scene.facts.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value.toLocaleString()}</dd></div>)}
                </dl>}
                {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
                {evidence.length > 0 && <p className={styles.source}>
                  GitHub evidence · {evidence.map((receipt, n) => <span key={receipt.id}>{n > 0 && " · "}<ReceiptLink receipt={receipt} compact /></span>)}
                </p>}
              </div>
            </Card>
          </motion.div>
        </div>
      </div>

      <div className={styles.footer}>
        {last > 0 && <p className={styles.navigationHint}>
          <span>Use arrow keys or select a progress marker</span>
          <span>Swipe or tap a progress marker</span>
        </p>}
        <button type="button" className={styles.evidenceButton} aria-expanded={receiptsOpen} aria-controls="receipts" onClick={() => setReceiptsOpen((open) => !open)}>
          Receipts ({wrap.receipts.length})
        </button>
      </div>

      {receiptsOpen && (
        <div id="receipts" className={styles.receipts}>
          <h3>Receipts</h3>
          {wrap.receipts.length === 0 ? <p>No public links for this recap.</p> : <ul>{wrap.receipts.map((receipt) => <li key={receipt.id}><ReceiptLink receipt={receipt} /></li>)}</ul>}
        </div>
      )}
    </section>
  );
}
