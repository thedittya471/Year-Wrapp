"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ReceiptText, X } from "lucide-react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { storySlides } from "../lib/story-slides.js";
import { cardPalettes, styleStory } from "../lib/card-designs.js";
import { recapCards } from "./RecapCards.jsx";
import OctoberChapter, { LAST_OCTOBER_BEAT, OCTOBER_CONTROLS, ProgramLinks } from "./OctoberChapter.jsx";
import Confetti from "./Confetti.jsx";
import ShareCard from "./ShareCard.jsx";
import WrapStats from "./WrapStats.jsx";
import styles from "./StoryPlayer.module.css";

const CHAPTERS = {
  opening: "Departure", activity: "Distance covered", projects: "Project map",
  languages: "Your toolkit", crossing: "Crossing paths", milestone: "Milestone",
  ending: "Your recap", base: "Base camp",
  cadence: "Consistency", season: "Activity by month", launches: "New projects", care: "Your work",
  achievements: "Achievements",
};

const SPRING = { stiffness: 250, damping: 32, mass: .7 };
const ARRIVAL = [.16, 1, .3, 1];

// Slide-change wipe. The new colour grows over the old scene, the scene is
// swapped while the screen is fully covered (SWAP_MS), then the colour
// shrinks away to reveal the new scene.
const WIPE_S = .85;
const SWAP_MS = 510;
const FORWARD_WIPES = [
  { from: "circle(0% at 100% 100%)", full: "circle(150% at 100% 100%)", to: "circle(0% at 0% 0%)" },
  { from: "inset(100% 0% 0% 0%)", full: "inset(0% 0% 0% 0%)", to: "inset(0% 0% 100% 0%)" },
  { from: "circle(0% at 0% 100%)", full: "circle(150% at 0% 100%)", to: "circle(0% at 100% 0%)" },
];
const BACKWARD_WIPE = { from: "circle(0% at 0% 0%)", full: "circle(150% at 0% 0%)", to: "circle(0% at 100% 100%)" };

// Where confetti goes off. Keyed by chapter, plus the final slide.
const artOf = (scene) => scene.chapter === "base" && scene.visual === "desk" ? "desk"
  : scene.chapter === "opening" && scene.visual === "calendar" && !scene.octoberRun ? "calendar" : null;
const CONFETTI = { achievements: "burst", cadence: "burst" };

function ReceiptLink({ receipt, compact = false }) {
  return (
    <a href={receipt.url} target="_blank" rel="noopener noreferrer">
      {compact ? <span className="sr-only">{receipt.title} · </span> : receipt.title}
      <span>{compact ? receipt.date : ` (${receipt.date})`}</span>
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

export default function StoryPlayer({ wrap, header, demo, connected = false, shareWrap = wrap }) {
  const [{ index, beat, direction, nav }, setPosition] = useState({ index: 0, beat: 0, direction: 1, nav: 0 });
  // What is actually on screen. It trails `index` while a wipe covers the stage.
  const [view, setView] = useState({ index: 0, beat: 0 });
  const touch = useRef(null);
  const stage = useRef(null);
  const receiptTrigger = useRef(null);
  const receiptsHeading = useRef(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const reduced = useReducedMotion();
  const tiltX = useSpring(0, SPRING);
  const tiltY = useSpring(0, SPRING);
  const trailX = useTransform(tiltX, (value) => value * -.55);
  const trailY = useTransform(tiltY, (value) => value * -.55);
  const textX = useTransform(tiltX, (value) => value * .22);
  const slides = useMemo(() => styleStory(storySlides(wrap, connected), wrap.username, wrap.year), [wrap, connected]);
  const last = slides.length - 1;
  const scene = slides[view.index] ?? slides[index];
  const shown = slides[view.index] ? view.index : index;
  const art = artOf(scene);
  const palette = cardPalettes[art ? "Midnight" : scene.palette];
  const target = cardPalettes[artOf(slides[index]) ? "Midnight" : slides[index].palette];
  const confettiColors = useMemo(() => [palette[2], palette[3], palette[4], palette[1]], [palette]);
  const wipe = direction < 0 ? BACKWARD_WIPE : FORWARD_WIPES[(nav - 1) % FORWARD_WIPES.length];
  const confetti = shown === last ? "both" : CONFETTI[scene.chapter];
  const Card = recapCards[scene.type];
  const [ground, ink, pop, flare, glow] = palette;
  const byId = new Map(wrap.receipts.map((receipt) => [receipt.id, receipt]));
  const evidence = scene.receiptIds.map((id) => byId.get(id)).filter(Boolean);
  const move = useCallback((step) => {
    setPosition((position) => {
      const { index: current, beat: currentBeat } = position;
      const maxBeat = LAST_OCTOBER_BEAT[slides[current].octoberRun?.kind] ?? 0;
      const nextBeat = currentBeat + step;
      if (nextBeat >= 0 && nextBeat <= maxBeat) return { ...position, beat: nextBeat, direction: step };
      const target = current + step;
      if (!slides[target]) return position;
      return { index: target, beat: step < 0 ? (LAST_OCTOBER_BEAT[slides[target].octoberRun?.kind] ?? 0) : 0, direction: step, nav: position.nav + 1 };
    });
  }, [slides]);

  useEffect(() => {
    const onKey = (event) => {
      if (receiptsOpen && event.key === "Escape") {
        setReceiptsOpen(false);
        receiptTrigger.current?.focus();
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, receiptsOpen]);

  useEffect(() => {
    if (reduced || nav === 0 || view.index === index) {
      setView((current) => (current.index === index && current.beat === beat ? current : { index, beat }));
      return undefined;
    }
    const timer = setTimeout(() => setView({ index, beat }), SWAP_MS);
    return () => clearTimeout(timer);
  }, [index, beat, nav, reduced, view.index]);

  useEffect(() => {
    stage.current?.scrollTo(0, 0);
    tiltX.jump(0);
    tiltY.jump(0);
  }, [view, tiltX, tiltY]);
  useEffect(() => { if (index === last) setReceiptsOpen(false); }, [index, last]);
  useEffect(() => { if (receiptsOpen) receiptsHeading.current?.focus(); }, [receiptsOpen]);

  const neutral = () => { tiltX.set(0); tiltY.set(0); };
  const content = <div className={styles.content}>
    {scene.date && <p className={styles.momentDate}>{scene.date}</p>}
    <h3 className={styles.headline}>{scene.text}</h3>
    {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
    <ProgramLinks programs={scene.programs} />
    {scene.action && <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
      {scene.action.label}<span className="sr-only"> opens in a new tab</span>
    </a>}
    {evidence.length > 0 && <p className={styles.source}>
      GitHub evidence · {evidence.map((receipt, n) => <span key={receipt.id}>{n > 0 && " · "}<ReceiptLink receipt={receipt} compact /></span>)}
    </p>}
  </div>;
  const finale = shareWrap
    ? <ShareCard wrap={shareWrap} demo={demo} combinedActivity={connected ? wrap.activity : undefined} />
    : <WrapStats scene={{ text: "Your wrap is ready.", caption: "The public share card is temporarily unavailable." }} reduced={reduced} />;
  const sceneBody = shown === last ? finale
    : scene.stat ? <WrapStats scene={scene} reduced={reduced} />
    : scene.octoberRun ? <OctoberChapter scene={scene} year={wrap.year} beat={view.beat} reduced={reduced} />
      : art ? <div className={styles.heroCopy}>{content}</div>
        : <Card scene={scene} activity={wrap.activity} colors={palette} reduced={reduced}>{content}</Card>;

  return (
    <section className={styles.player} style={{ "--ground": ground, "--ink": ink, "--pop": pop, "--flare": flare, "--glow": glow }} aria-label="Your year in scenes">
      <div className={styles.header}>{header}</div>
      <div className={styles.chapterBar}>
        <strong>{CHAPTERS[slides[index].chapter]}</strong><span>{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
      </div>
      <nav className={styles.progress} aria-label="Jump to a scene">
        <span className="sr-only" role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={slides.length}
          aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${slides.length}`} />
        {slides.map((slide, n) => (
          <button key={slide.id} type="button" aria-label={`Go to scene ${n + 1}`}
            aria-current={n === index ? "step" : undefined} disabled={last === 0}
            data-state={n === index ? "current" : n < index ? "done" : "todo"}
            onClick={() => setPosition((position) => ({ index: n, beat: 0, direction: n < position.index ? -1 : 1, nav: n === position.index ? position.nav : position.nav + 1 }))} />
        ))}
      </nav>

      <div ref={stage} className={styles.stage} aria-live="polite"
        onPointerMove={(event) => {
          if (reduced || event.pointerType !== "mouse" || event.target.closest("input, select")) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          tiltX.set(42 * ((event.clientX - bounds.left) / bounds.width - .5));
          tiltY.set(28 * ((event.clientY - bounds.top) / bounds.height - .5));
        }}
        onPointerLeave={neutral}
        onTouchStart={(event) => {
          touch.current = event.touches.length === 1 && !event.target.closest("a, button, input, select")
            ? [event.touches[0].clientX, event.touches[0].clientY] : null;
        }}
        onTouchMove={(event) => {
          if (reduced || !touch.current || event.touches.length !== 1) return;
          const dx = event.touches[0].clientX - touch.current[0];
          const dy = event.touches[0].clientY - touch.current[1];
          if (Math.abs(dx) > Math.abs(dy)) tiltX.set(Math.max(-95, Math.min(95, dx)));
        }}
        onTouchCancel={() => { touch.current = null; neutral(); }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          neutral();
          if (!start || event.touches.length) return;
          const dx = event.changedTouches[0].clientX - start[0];
          const dy = event.changedTouches[0].clientY - start[1];
          if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
          move(dx < 0 ? 1 : -1);
        }}>
        <div key={scene.id} className={styles.scene} data-chapter={scene.chapter} data-art={art ?? undefined}
          data-card-design={scene.octoberRun || scene.stat || art ? undefined : scene.type}>
          <div className={styles.backdrop} aria-hidden="true">
            <motion.div className={styles.depth} style={reduced ? undefined : { x: trailX, y: trailY }}>
              {art && <motion.div className={styles.sceneArt}
                initial={reduced ? false : { scale: 1.12, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: reduced ? 0 : .8, ease: ARRIVAL, delay: nav > 0 ? .1 : 0 }} />}
            </motion.div>
          </div>
          <motion.div className={styles.sceneSurface} style={reduced ? undefined : { x: textX }}>
            <motion.div initial={reduced ? false : { y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              transition={{ duration: reduced ? 0 : .55, ease: ARRIVAL, delay: nav > 0 ? .12 : 0 }}>
              {sceneBody}
            </motion.div>
          </motion.div>
        </div>
      </div>

      <div className={styles.wipe} aria-hidden="true">
        {nav > 0 && !reduced && <>
          <motion.div key={`${nav}-under`} className={styles.wipeLayer} style={{ background: target[3] }}
            initial={{ clipPath: wipe.from }}
            animate={{ clipPath: [wipe.from, wipe.full, wipe.full, wipe.to] }}
            transition={{ duration: WIPE_S, times: [0, .45, .7, 1], ease: "easeInOut" }} />
          <motion.div key={`${nav}-over`} className={styles.wipeLayer} style={{ background: target[2] }}
            initial={{ clipPath: wipe.from }}
            animate={{ clipPath: [wipe.from, wipe.from, wipe.full, wipe.full, wipe.to] }}
            transition={{ duration: WIPE_S, times: [0, .1, .55, .68, .95], ease: "easeInOut" }} />
        </>}
        {confetti && !reduced && <Confetti key={scene.id} colors={confettiColors} variant={confetti} delay={nav > 0 ? .2 : .5} />}
      </div>

      <div className={styles.footer}>
        <button type="button" className={styles.directionButton} aria-label="Previous scene" disabled={index === 0 && beat === 0} onClick={() => move(-1)}>
          <ArrowLeft aria-hidden="true" />
        </button>
        {index < last && <button ref={receiptTrigger} type="button" className={styles.evidenceButton} aria-expanded={receiptsOpen} aria-controls="receipts" onClick={() => setReceiptsOpen((open) => !open)}>
          <ReceiptText aria-hidden="true" /> Receipts <span>{wrap.receipts.length}</span>
        </button>}
        {index < last && <button type="button" className={styles.continueButton} onClick={() => move(1)}>
          {OCTOBER_CONTROLS[slides[index].octoberRun?.kind]?.[beat] ?? "Continue"} <ArrowRight aria-hidden="true" />
        </button>}
      </div>

      {receiptsOpen && (
        <div id="receipts" className={styles.receipts} aria-labelledby="receipts-heading">
          <div className={styles.receiptsHeader}>
            <h3 ref={receiptsHeading} tabIndex={-1} id="receipts-heading">Receipts</h3>
            <button type="button" aria-label="Close receipts" onClick={() => { setReceiptsOpen(false); receiptTrigger.current?.focus(); }}><X aria-hidden="true" /></button>
          </div>
          {scene.octoberRun && <p>{scene.caption}</p>}
          {wrap.receipts.length === 0 ? <p>No links for this recap.</p> : <ul>{wrap.receipts.map((receipt) => <li key={receipt.id}><ReceiptLink receipt={receipt} /></li>)}</ul>}
          {slides.filter(({ stat }) => stat).map(({ id, text, metric, ranking, facts, caption, badges }) => (
            <section key={id} className={styles.receiptDetail}>
              <h4>{text}</h4>
              {metric && <p><strong>{metric.value.toLocaleString()}</strong> {metric.label}</p>}
              {facts?.length > 0 && <ul>{facts.map(([value, label]) => <li key={label}>{label} · {value.toLocaleString()}</li>)}</ul>}
              {ranking?.length > 0 && <ol>{ranking.map(({ name, detail }) => <li key={name}>{name} · {detail}</li>)}</ol>}
              {badges?.length > 0 && <ul>{badges.map(({ title, proof }) => <li key={title}><strong>{title}</strong> {proof}</li>)}</ul>}
              {caption && <p>{caption}</p>}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
