"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { storySlides } from "../lib/story-slides.js";
import { cardPalettes, styleStory } from "../lib/card-designs.js";
import { recapCards } from "./RecapCards.jsx";
import OctoberChapter, { LAST_OCTOBER_BEAT, OCTOBER_CONTROLS, ProgramLinks } from "./OctoberChapter.jsx";
import BlurText from "./reactbits/BlurText.jsx";
import Confetti from "./Confetti.jsx";
import ShareCard from "./ShareCard.jsx";
import WrappedSlideBackdrop from "./WrappedSlideBackdrop.jsx";
import WrapStats from "./WrapStats.jsx";
import styles from "./StoryPlayer.module.css";

const SPRING = { stiffness: 260, damping: 30, mass: .65 };
const ARRIVAL = [.16, 1, .3, 1];
const SLIDE_S = .62;
const WHEEL_THRESHOLD = 36;
const WHEEL_GESTURE_GAP_MS = 160;
const WHEEL_COOLDOWN_MS = 680;
const IDLE_HINT_MS = 3500;
const REEL_VARIANTS = {
  enter: (dir) => ({ y: dir < 0 ? "-100%" : "100%" }),
  center: { y: "0%" },
  exit: (dir) => ({ y: dir < 0 ? "100%" : "-100%" }),
};
const DESIGN_MOTION = {
  orbit: {
    initial: (d) => ({ y: d * 32, rotate: d * -3, scale: .96, opacity: 0 }),
    animate: { y: 0, rotate: 0, scale: 1, opacity: 1 },
    transition: { duration: .68, ease: ARRIVAL, delay: .08 },
  },
  aurora: {
    initial: (d) => ({ y: d * 44, scale: .94, opacity: 0 }),
    animate: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: .75, ease: ARRIVAL, delay: .06 },
  },
  blueprint: {
    initial: (d) => ({ y: d * 34, x: -18, opacity: 0 }),
    animate: { y: 0, x: 0, opacity: 1 },
    transition: { duration: .6, ease: ARRIVAL, delay: .08 },
  },
  heatmap: {
    initial: (d) => ({ y: d * 28, scale: .97, opacity: 0 }),
    animate: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: .58, ease: ARRIVAL, delay: .07 },
  },
  signal: {
    initial: (d) => ({ y: d * 30, x: 20, opacity: 0 }),
    animate: { y: 0, x: 0, opacity: 1 },
    transition: { duration: .62, ease: ARRIVAL, delay: .08 },
  },
  terminal: {
    initial: (d) => ({ y: d * 22, opacity: 0 }),
    animate: { y: 0, opacity: 1 },
    transition: { duration: .52, ease: ARRIVAL, delay: .08 },
  },
  summit: {
    initial: (d) => ({ y: d * 52, scale: .95, opacity: 0 }),
    animate: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: .72, ease: ARRIVAL, delay: .07 },
  },
  "field-notes": {
    initial: (d) => ({ y: d * 34, rotate: d * 2.2, opacity: 0 }),
    animate: { y: 0, rotate: 0, opacity: 1 },
    transition: { duration: .64, ease: ARRIVAL, delay: .08 },
  },
  ticket: {
    initial: (d) => ({ y: d * 38, rotate: d * -2, x: 12, opacity: 0 }),
    animate: { y: 0, rotate: 0, x: 0, opacity: 1 },
    transition: { duration: .64, ease: ARRIVAL, delay: .08 },
  },
  medal: {
    initial: (d) => ({ y: d * 24, scale: .9, opacity: 0 }),
    animate: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: .68, ease: ARRIVAL, delay: .09 },
  },
  default: {
    initial: (d) => ({ y: d * 36, scale: .97, opacity: 0 }),
    animate: { y: 0, scale: 1, opacity: 1 },
    transition: { duration: .62, ease: ARRIVAL, delay: .07 },
  },
};

// Where confetti goes off. Keyed by chapter, plus the final slide.
const artOf = (scene) => scene.chapter === "base" && scene.visual === "desk" ? "desk"
  : scene.chapter === "opening" && scene.visual === "calendar" && !scene.octoberRun ? "calendar" : null;
const CONFETTI = { achievements: "burst", cadence: "burst" };

function ReceiptLink({ receipt }) {
  return (
    <a href={receipt.url} target="_blank" rel="noopener noreferrer">
      <span className="sr-only">{receipt.title} · </span>
      <span>{receipt.date}</span>
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

export default function StoryPlayer({ wrap, header, demo, connected = false, shareWrap = wrap }) {
  const [{ index, beat, direction, nav }, setPosition] = useState({ index: 0, beat: 0, direction: 1, nav: 0 });
  const touch = useRef(null);
  const stage = useRef(null);
  const wheelDelta = useRef(0);
  const wheelLockUntil = useRef(0);
  const lastWheelTime = useRef(0);
  const lastWheelAbsDelta = useRef(0);
  const gestureConsumed = useRef(false);
  const [idle, setIdle] = useState(false);
  const reduced = useReducedMotion();
  const tiltX = useSpring(0, SPRING);
  const tiltY = useSpring(0, SPRING);
  const trailX = useTransform(tiltX, (value) => value * -.55);
  const trailY = useTransform(tiltY, (value) => value * -.55);
  const textX = useTransform(tiltX, (value) => value * .22);
  const slides = useMemo(() => styleStory(storySlides(wrap, connected), wrap.username, wrap.year), [wrap, connected]);
  const last = slides.length - 1;
  const scene = slides[index];
  const art = artOf(scene);
  const palette = cardPalettes[art ? "Volt" : scene.palette];
  const confettiColors = useMemo(() => [palette[2], palette[3], palette[4], palette[1]], [palette]);
  const confetti = index === last ? "both" : CONFETTI[scene.chapter];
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
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown" && event.key !== "PageUp" && event.key !== "PageDown") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  useEffect(() => {
    stage.current?.querySelector(`[data-scene-id="${scene.id}"]`)?.scrollTo(0, 0);
    tiltX.jump(0);
    tiltY.jump(0);
  }, [index, beat, scene.id, tiltX, tiltY]);
  useEffect(() => {
    setIdle(false);
    if (index >= last) return undefined;
    const timer = setTimeout(() => setIdle(true), IDLE_HINT_MS);
    return () => clearTimeout(timer);
  }, [index, beat, last]);

  const designKey = scene.octoberRun || scene.stat || art ? "default" : (scene.type ?? "default");
  const surfaceMotion = DESIGN_MOTION[designKey] ?? DESIGN_MOTION.default;

  const neutral = () => { tiltX.set(0); tiltY.set(0); };
  const content = <div className={styles.content}>
    {scene.date && <p className={styles.momentDate}>{scene.date}</p>}
    <h3 className={styles.headline}>
      <BlurText key={scene.id} text={scene.text} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />
    </h3>
    {scene.caption && <p className={styles.caption}>{scene.caption}</p>}
    <ProgramLinks programs={scene.programs} />
    {scene.action && <a className={styles.sceneAction} href={scene.action.url} target="_blank" rel="noopener noreferrer">
      {scene.action.label}<span className="sr-only"> opens in a new tab</span>
    </a>}
    {evidence.length > 0 && <p className={styles.source}>
      GitHub evidence · {evidence.map((receipt, n) => <span key={receipt.id}>{n > 0 && " · "}<ReceiptLink receipt={receipt} /></span>)}
    </p>}
  </div>;
  const finale = (connected ? wrap : shareWrap)
    ? <ShareCard wrap={connected ? wrap : shareWrap} demo={demo} connected={connected} />
    : <WrapStats scene={{ text: "Your wrap is ready.", caption: "The public share card is temporarily unavailable." }} reduced={reduced} />;
  const sceneBody = index === last ? finale
    : scene.stat ? <WrapStats scene={scene} reduced={reduced} />
    : scene.octoberRun ? <OctoberChapter scene={scene} year={wrap.year} beat={beat} reduced={reduced} />
      : art ? <div className={styles.heroCopy}>{content}</div>
        : <Card scene={scene} activity={wrap.activity} colors={palette} reduced={reduced}>{content}</Card>;

  return (
    <section className={styles.player} style={{ "--ground": ground, "--ink": ink, "--pop": pop, "--flare": flare, "--glow": glow }} aria-label="Your year in scenes">
      <div className={styles.header}>{header}</div>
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
        onWheel={(event) => {
          if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
          const active = event.currentTarget.querySelector(`[data-scene-id="${scene.id}"]`);
          if (active && active.scrollHeight > active.clientHeight + 2) {
            const atTop = active.scrollTop <= 2;
            const atBottom = active.scrollTop + active.clientHeight >= active.scrollHeight - 2;
            if ((event.deltaY < 0 && !atTop) || (event.deltaY > 0 && !atBottom)) return;
          }
          const now = Date.now();
          const absDelta = Math.abs(event.deltaY);
          if (now - lastWheelTime.current > WHEEL_GESTURE_GAP_MS) {
            gestureConsumed.current = false;
            wheelDelta.current = 0;
          }
          lastWheelTime.current = now;
          if (gestureConsumed.current) {
            const isNewFlick = now >= wheelLockUntil.current && absDelta > lastWheelAbsDelta.current * 1.8 && absDelta >= 40;
            lastWheelAbsDelta.current = absDelta;
            if (!isNewFlick) return;
            gestureConsumed.current = false;
            wheelDelta.current = 0;
          }
          lastWheelAbsDelta.current = absDelta;
          wheelDelta.current += event.deltaY;
          if (Math.abs(wheelDelta.current) < WHEEL_THRESHOLD) return;
          const step = wheelDelta.current > 0 ? 1 : -1;
          wheelDelta.current = 0;
          gestureConsumed.current = true;
          wheelLockUntil.current = now + WHEEL_COOLDOWN_MS;
          move(step);
        }}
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
          if (Math.abs(dy) > Math.abs(dx)) tiltY.set(Math.max(-95, Math.min(95, dy)));
        }}
        onTouchCancel={() => { touch.current = null; neutral(); }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          neutral();
          if (!start || event.touches.length) return;
          const dx = event.changedTouches[0].clientX - start[0];
          const dy = event.changedTouches[0].clientY - start[1];
          if (Math.abs(dy) < 45 || Math.abs(dy) <= Math.abs(dx)) return;
          const active = event.currentTarget.querySelector(`[data-scene-id="${scene.id}"]`);
          if (active && active.scrollHeight > active.clientHeight + 2) {
            const atTop = active.scrollTop <= 2;
            const atBottom = active.scrollTop + active.clientHeight >= active.scrollHeight - 2;
            if ((dy > 0 && !atTop) || (dy < 0 && !atBottom)) return;
          }
          move(dy < 0 ? 1 : -1);
        }}>
        <AnimatePresence initial={false} custom={direction} mode="sync">
          <motion.div
            key={scene.id}
            custom={direction}
            variants={reduced ? undefined : REEL_VARIANTS}
            initial={reduced ? false : "enter"}
            animate={reduced ? undefined : "center"}
            exit={reduced ? undefined : "exit"}
            transition={reduced ? { duration: 0 } : { duration: SLIDE_S, ease: ARRIVAL }}
            className={styles.scene}
            data-scene-id={scene.id}
            data-chapter={scene.chapter}
            data-art={art ?? undefined}
            data-card-design={scene.octoberRun || scene.stat || art ? undefined : scene.type}>
            <div className={styles.backdrop} aria-hidden="true">
              <motion.div className={styles.depth} style={reduced ? undefined : { x: trailX, y: trailY }}>
                <WrappedSlideBackdrop chapter={scene.chapter} pop={pop} flare={flare} reduced={Boolean(reduced)} art={art} />
                {art && <motion.div className={styles.sceneArt}
                  initial={reduced ? false : { scale: 1.08, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: reduced ? 0 : .7, ease: ARRIVAL, delay: nav > 0 ? .08 : 0 }} />}
              </motion.div>
            </div>
            <motion.div className={styles.sceneSurface} style={reduced ? undefined : { x: textX }}>
              <motion.div
                initial={reduced || nav === 0 ? false : surfaceMotion.initial(direction)}
                animate={reduced ? undefined : surfaceMotion.animate}
                transition={reduced ? { duration: 0 } : surfaceMotion.transition}>
                {sceneBody}
              </motion.div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {confetti && !reduced && (
        <div className={styles.wipe} aria-hidden="true">
          <Confetti key={scene.id} colors={confettiColors} variant={confetti} delay={nav > 0 ? .2 : .5} />
        </div>
      )}

      {index < last && (
        <div className={styles.scrollCue}>
          <button
            type="button"
            className={styles.scrollArrow}
            aria-label={OCTOBER_CONTROLS[slides[index].octoberRun?.kind]?.[beat] ?? "Continue"}
            onClick={() => move(1)}>
            <motion.span aria-hidden="true"
              animate={reduced ? undefined : { y: [0, 4, 0] }}
              transition={reduced ? undefined : { duration: 2.2, repeat: Infinity, ease: "easeInOut" }}>
              <ArrowDown />
            </motion.span>
          </button>
          <AnimatePresence>
            {idle && (
              <motion.span
                className={styles.scrollHint}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                transition={{ duration: reduced ? 0 : .35, ease: ARRIVAL }}>
                Scroll to bottom
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
