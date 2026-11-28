"use client";

import { useEffect, useRef, useState } from "react";
import { storySlides } from "../lib/story-slides.js";
import styles from "./StoryPlayer.module.css";

const METRICS = [
  ["commit_authored", "Commits"], ["pr_opened", "PRs opened"], ["pr_merged", "PRs merged"],
  ["issue_opened", "Issues opened"], ["review_submitted", "Reviews"], ["repo_created", "Repos created"],
];

function ReceiptLink({ r, compact = false }) {
  return (
    <a href={r.url} target="_blank" rel="noopener noreferrer">
      {compact ? <span className="sr-only">{r.title} · </span> : r.title}
      <span className={styles.date}>{compact ? r.date : ` (${r.date})`}</span>
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

export default function StoryPlayer({ wrap, ending = null }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const slides = storySlides(wrap);
  const last = slides.length - 1;
  const scene = slides[index];
  const byId = new Map(wrap.receipts.map((r) => [r.id, r]));
  const sceneReceipts = scene.receiptIds.map((id) => byId.get(id)).filter(Boolean);

  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(last, i + 1));

  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      if (e.key === "ArrowRight") setIndex((i) => Math.min(last, i + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  return (
    <section className={styles.player} aria-label="Your year in scenes">
      <div className={styles.progress} role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={slides.length}
        aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${slides.length}`}>
        {slides.map((s, n) => <span key={s.id} className={n <= index ? styles.done : styles.todo} />)}
      </div>

      <div key={scene.id} className={styles.scene} data-visual={scene.visual} aria-live="polite"
        onTouchStart={(e) => {
          if (e.touches.length !== 1 || e.target.closest("a")) { touchStart.current = null; return; }
          const { clientX: x, clientY: y } = e.touches[0];
          touchStart.current = { x, y };
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start || e.touches.length) return;
          const { clientX, clientY } = e.changedTouches[0];
          const dx = clientX - start.x;
          if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(clientY - start.y)) return;
          if (dx < 0) next();
          else prev();
        }}>
        <div className={styles.visual} aria-hidden="true" />
        <div className={styles.copy}>
          <p className={styles.identity}>@{wrap.username} <span>{wrap.year}</span></p>
          <h3 className={styles.headline}>{scene.text}</h3>
          {scene.metric && <p className={styles.heroMetric}><strong>{scene.metric.value.toLocaleString()}</strong>{scene.metric.label}</p>}
          {scene.ranking && <ol className={styles.ranking}>
            {scene.ranking.map(({ name, detail }) => <li key={name}><span>{name}</span><small>{detail}</small></li>)}
          </ol>}
          {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
          {sceneReceipts.length > 0 && (
            <p className={styles.source}>
              View on GitHub · {sceneReceipts.map((r, n) => <span key={r.id}>{n > 0 && " · "}<ReceiptLink r={r} compact /></span>)}
            </p>
          )}
        </div>
      </div>

      <div className={styles.controls}>
        <button type="button" onClick={prev} disabled={index === 0}>Previous</button>
        <button type="button" onClick={next} disabled={index === last}>Next</button>
        <button type="button" onClick={() => setIndex(0)} disabled={index === 0 && last > 0}>Replay</button>
        <button type="button" className={styles.secondary} aria-expanded={receiptsOpen} aria-controls="receipts" onClick={() => setReceiptsOpen((o) => !o)}>
          Receipts ({wrap.receipts.length})
        </button>
      </div>

      {ending && <div hidden={index !== last}>{ending}</div>}

      {index === 0 && wrap.activity?.activeDays > 0 && (
        <details className={styles.receipts}>
          <summary>{wrap.scope === "connected" ? "Observed connected activity" : "Observed public activity"}</summary>
          <dl className={styles.metrics}>
            {[
              [wrap.activity.activeDays, "Active days"], [wrap.activity.repositories, "Repositories"],
              ...METRICS.map(([kind, label]) => [wrap.activity.counts[kind], label]),
            ].filter(([value]) => value > 0).map(([value, label]) => (
              <div key={label}><dt>{label}</dt><dd>{value.toLocaleString()}</dd></div>
            ))}
          </dl>
        </details>
      )}

      {receiptsOpen && (
        <div id="receipts" className={styles.receipts}>
          <h3>Receipts</h3>
          {wrap.receipts.length === 0 ? <p>No public links for this recap.</p> : <ul>{wrap.receipts.map((r) => <li key={r.id}><ReceiptLink r={r} /></li>)}</ul>}
        </div>
      )}
    </section>
  );
}
