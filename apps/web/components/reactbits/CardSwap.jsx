"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import "./CardSwap.css";

const ARRIVAL = [0.22, 1, 0.36, 1];
const ORDINALS = ["1ST", "2ND", "3RD", "4TH", "5TH"];

export default function CardSwap({ items, packTitle = "Your Top Projects", itemLabel = "TOP PROJECT", reduced = false }) {
  const [index, setIndex] = useState(0);
  const [packCycle, setPackCycle] = useState(0);
  const current = items[index];
  const isLast = index + 1 >= items.length;
  const action = isLast ? "Replay pack" : "Show next card";
  const buttonLabel = `Rank ${index + 1}, ${current.name}, ${current.detail}. ${action}`;
  const nameBreak = current.name.indexOf("/") + 1;
  const titleLines = packTitle.split(" ");

  return (
    <div className="card-swap-shell">
      <motion.button
        key={`deck-${packCycle}`}
        type="button"
        className="card-swap-deck"
        aria-label={buttonLabel}
        initial={reduced ? false : { y: 92, scale: 0.88, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ duration: reduced ? 0 : 1.05, delay: reduced ? 0 : 1.25, ease: ARRIVAL }}
        onClick={() => {
          setIndex((position) => {
            if (position + 1 < items.length) return position + 1;
            setPackCycle((cycle) => cycle + 1);
            return 0;
          });
        }}
      >
        {items.slice(index + 1).map(({ name }, depth) => (
          <span
            key={name}
            className="card-swap-back"
            aria-hidden="true"
            style={{ "--depth": depth + 1 }}
          />
        ))}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={`${packCycle}-${current.name}`}
            className="card-swap-front"
            aria-hidden="true"
            initial={reduced ? false : { opacity: 0.75, scale: 0.94, x: 10, y: 10 }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
            exit={reduced ? undefined : { opacity: 0, x: -72, y: 14, rotate: -8, scale: 0.94, zIndex: 3 }}
            transition={{ duration: reduced ? 0 : 0.62, ease: ARRIVAL }}
          >
            <span className="card-swap-main">
              <span className="card-swap-top">
                <span className="card-swap-crest">#{index + 1}</span>
                <span className="card-swap-rank">
                  #{String(index + 1).padStart(2, "0")} · TOP {items.length}
                </span>
              </span>
              <strong className="card-swap-name">{current.name.slice(0, nameBreak)}<wbr />{current.name.slice(nameBreak)}</strong>
              <span className="card-swap-divider" />
              <span className="card-swap-detail">{current.detail}</span>
              <span className="card-swap-foot">
                <span className="card-swap-pips">
                  {items.map((item, pipIndex) => (
                    <i key={item.name} data-active={pipIndex === index} data-done={pipIndex < index} />
                  ))}
                </span>
                <span className="card-swap-action">{action}</span>
              </span>
            </span>
            <span className="card-swap-spine">
              <span className="card-swap-spine-brand">2026WRAPPED</span>
              <span className="card-swap-spine-rank">
                {`${ORDINALS[index] ?? `#${index + 1}`} ${itemLabel}`}
              </span>
              <span className="card-swap-spine-num">
                {String(index + 1).padStart(2, "0")}
              </span>
            </span>
          </motion.span>
        </AnimatePresence>
      </motion.button>

      {!reduced && index === 0 && (
        <div key={`pack-${packCycle}`} className="card-swap-pack" aria-hidden="true">
          <motion.div
            className="card-swap-pack-strip"
            initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
            animate={{ y: -170, x: 26, rotate: -12, opacity: 0 }}
            transition={{ duration: 0.95, delay: 0.85, ease: ARRIVAL }}
          />
          <motion.div
            className="card-swap-pack-body"
            initial={{ y: 0, rotate: 0, opacity: 1 }}
            animate={{ y: 230, rotate: 2, opacity: 0 }}
            transition={{ duration: 1.05, delay: 1.45, ease: ARRIVAL }}
          >
            <div className="card-swap-pack-grid">
              <span className="card-swap-pack-title">
                {titleLines.map((line, idx) => (
                  <span key={`${line}-${idx}`}>{line}</span>
                ))}
              </span>
              <span className="card-swap-pack-brand">2026WRAPPED</span>
            </div>
            <div className="card-swap-pack-meta">
              <span>TRADING CARD PACK</span>
              <span>#1-{items.length}</span>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
