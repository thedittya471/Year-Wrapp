"use client";

import { useEffect, useState } from "react";
import styles from "./StoryPlayer.module.css";

const ICONS = {
  calendar: <path d="M4 7h16v13H4zM4 11h16M8 4v4M16 4v4" />,
  repo: <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  pr: <path d="M6 4v16M6 8a2 2 0 1 0 0-.01M18 20a2 2 0 1 0 0-.01M18 16V9a3 3 0 0 0-3-3h-3m0 0 2-2m-2 2 2 2" />,
  desk: <path d="M3 10h18M5 10v9M19 10v9M7 10V6h10v4" />,
};

// An unfamiliar visual kind has no icon: the plain-text treatment still shows the scene.
function Visual({ kind }) {
  const icon = ICONS[kind];
  return (
    <div className={styles.visual} data-visual={icon ? kind : "plain"} aria-hidden="true">
      {icon && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>}
    </div>
  );
}

function ReceiptLink({ r }) {
  return (
    <a href={r.url} target="_blank" rel="noopener noreferrer">
      {r.title} <span className={styles.date}>({r.date})</span>
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

export default function StoryPlayer({ wrap, ending = null }) {
  const [index, setIndex] = useState(0);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const last = wrap.scenes.length - 1;
  const scene = wrap.scenes[index];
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
      <div className={styles.progress} role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={wrap.scenes.length}
        aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${wrap.scenes.length}`}>
        {wrap.scenes.map((s, n) => <span key={s.id} className={n <= index ? styles.done : styles.todo} />)}
      </div>

      <div key={scene.id} className={styles.scene} aria-live="polite">
        <Visual kind={scene.visual} />
        <p className={styles.headline}>{scene.text}</p>
        {sceneReceipts.length > 0 && (
          <p className={styles.source}>Source: {sceneReceipts.map((r, n) => <span key={r.id}>{n > 0 && ", "}<ReceiptLink r={r} /></span>)}</p>
        )}
      </div>

      {ending && <div hidden={index !== last}>{ending}</div>} {/* always mounted so the chosen card survives stepping back */}

      <div className={styles.controls}>
        <button type="button" onClick={prev} disabled={index === 0}>Previous</button>
        <button type="button" onClick={next} disabled={index === last}>Next</button>
        <button type="button" onClick={() => setIndex(0)} disabled={index === 0 && last > 0}>Replay</button>
        <button type="button" className={styles.secondary} aria-expanded={receiptsOpen} aria-controls="receipts" onClick={() => setReceiptsOpen((o) => !o)}>
          Receipts ({wrap.receipts.length})
        </button>
      </div>

      {receiptsOpen && (
        <div id="receipts" className={styles.receipts}>
          <h3>Receipts</h3>
          {wrap.receipts.length === 0 ? <p>No public links for this recap.</p> : <ul>{wrap.receipts.map((r) => <li key={r.id}><ReceiptLink r={r} /></li>)}</ul>}
        </div>
      )}
    </section>
  );
}
