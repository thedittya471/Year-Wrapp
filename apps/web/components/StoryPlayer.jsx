"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { storySlides } from "../lib/story-slides.js";
import ExpeditionTerrain from "./ExpeditionTerrain.jsx";
import styles from "./StoryPlayer.module.css";

const CHAPTERS = {
  opening: "Departure", activity: "Distance covered", projects: "Project map",
  languages: "Field kit", crossing: "Crossing paths", milestone: "Milestone",
  ending: "The reveal", base: "Base camp",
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
        <motion.li key={name} initial={reduced ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }}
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

function SceneArtwork({ chapter, reduced }) {
  const terrain = chapter === "opening" || chapter === "ending";
  return (
    <div aria-hidden="true" className={styles.art}>
      <div className={styles.grid} />
      {chapter === "activity" ? (
        <div className={styles.track}>
          {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ "--step": i }} />)}
        </div>
      ) : chapter === "crossing" ? (
        <div className={styles.branchMap}>
          <i /><i /><i /><i /><i />
        </div>
      ) : (
        <div className={styles.contours}>
          {Array.from({ length: 5 }, (_, i) => <i key={i} style={{ "--ring": i }} />)}
          <span className={styles.pin} />
        </div>
      )}
      {terrain && !reduced && <ExpeditionTerrain reduced={reduced} />}
    </div>
  );
}

export default function StoryPlayer({ wrap, header }) {
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const stage = useRef(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const reduced = useReducedMotion();
  const slides = storySlides(wrap);
  const last = slides.length - 1;
  const scene = slides[index];
  const byId = new Map(wrap.receipts.map((receipt) => [receipt.id, receipt]));
  const evidence = scene.receiptIds.map((id) => byId.get(id)).filter(Boolean);
  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(last, i + 1));

  useEffect(() => {
    const onKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
      if (event.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      if (event.key === "ArrowRight") setIndex((i) => Math.min(last, i + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  useEffect(() => { stage.current?.scrollTo(0, 0); }, [index]);

  return (
    <section className={styles.player} data-theme={scene.chapter} aria-label="Your year in scenes">
      <div className={styles.header}>{header}</div>
      <div className={styles.chapterBar}>
        <strong>{CHAPTERS[scene.chapter]}</strong><span>{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
      </div>
      <div className={styles.progress} role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={slides.length}
        aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${slides.length}`}>
        {slides.map((slide, n) => <span key={slide.id} data-state={n === index ? "current" : n < index ? "done" : "todo"} />)}
      </div>

      <div ref={stage} className={styles.stage} aria-live="polite"
        onTouchStart={(event) => {
          touch.current = event.touches.length === 1 && !event.target.closest("a")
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
        <motion.div key={scene.id} className={styles.scene} data-chapter={scene.chapter}
          initial={reduced ? false : { opacity: .35, y: 10 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : .43, ease: [.2, .7, .2, 1] }}>
          <SceneArtwork chapter={scene.chapter} reduced={reduced} />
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
        </motion.div>
      </div>

      <div className={styles.controls}>
        <button type="button" className={styles.secondary} onClick={prev} disabled={index === 0}>Previous</button>
        <button type="button" onClick={next} disabled={index === last}>Next <span aria-hidden="true">↗</span></button>
        <button type="button" className={styles.secondary} onClick={() => setIndex(0)} disabled={index === 0 && last > 0}>Replay</button>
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
