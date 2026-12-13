"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, List } from "lucide-react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { storySlides } from "../lib/story-slides.js";
import { cardPalettes, styleStory } from "../lib/card-designs.js";
import { recapCards } from "./RecapCards.jsx";
import OctoberChapter, { LAST_OCTOBER_BEAT, OCTOBER_CONTROLS, ProgramLinks } from "./OctoberChapter.jsx";
import BlurText from "./reactbits/BlurText.jsx";
import ClickSpark from "./reactbits/ClickSpark.jsx";
import FoldText from "./reactbits/FoldText.jsx";
import GradientText from "./reactbits/GradientText.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import SplitText from "./reactbits/SplitText.jsx";
import Confetti from "./Confetti.jsx";
import ShareCard from "./ShareCard.jsx";
import WrappedSlideBackdrop from "./WrappedSlideBackdrop.jsx";
import WrapStats from "./WrapStats.jsx";
import styles from "./StoryPlayer.module.css";

const SPRING = { stiffness: 260, damping: 30, mass: .65 };
const ARRIVAL = [.16, 1, .3, 1];
const SLIDE_S = .42;
const WHEEL_THRESHOLD = 72;
const TOUCH_THRESHOLD = 45;
const WHEEL_GESTURE_GAP_MS = 160;
const WHEEL_COOLDOWN_MS = 680;
const IDLE_HINT_MS = 3500;
const REEL_VARIANTS = {
  enter: (direction) => ({ y: direction * 42, scale: 1.035, opacity: 0 }),
  center: { y: 0, scale: 1, opacity: 1 },
  exit: (direction) => ({ y: direction * -38, scale: 0.975, opacity: 0 }),
};

function canScrollScene(stage, id, step) {
  const scene = stage.querySelector(`[data-scene-id="${id}"]`);
  if (!scene || scene.scrollHeight <= scene.clientHeight + 2) return false;
  return step < 0 ? scene.scrollTop > 2 : scene.scrollTop + scene.clientHeight < scene.scrollHeight - 2;
}

function ReelScene({ children, ...props }) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={!present || undefined}>{children}</motion.div>;
}

const artOf = (scene) => scene.chapter === "base" && scene.visual === "desk" ? "desk"
  : scene.chapter === "opening" && scene.visual === "calendar" && !scene.octoberRun ? "calendar" : null;
// Chapter moments that earn a celebration.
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

function SlideHeadline({ id, chapter, text, ink, pop, flare, reduced }) {
  if (reduced) return text;
  if (chapter === "activity" || chapter === "cadence" || chapter === "season") {
    return <SplitText key={id} text={text} splitType="words" effect="rise" trigger="mount" delay={30} duration={0.55} textAlign="inherit" tag="span" />;
  }
  if (chapter === "projects" || chapter === "launches") {
    return <GradientText key={id} colors={[ink, pop, flare]} animationSpeed={6}>{text}</GradientText>;
  }
  if (chapter === "languages" || chapter === "crossing") {
    return <ShinyText key={id} text={text} color={ink} shineColor={pop} speed={1.4} trigger="view" />;
  }
  if (chapter === "milestone" || chapter === "care" || chapter === "achievements") {
    return <FoldText key={id} text={text} splitBy="word" trigger="mount" duration={0.48} stagger={0.04} />;
  }
  return <BlurText key={id} text={text} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />;
}

export default function StoryPlayer({ wrap, header, demo }) {
  const [{ index, beat, direction, nav }, setPosition] = useState({ index: 0, beat: 0, direction: 1, nav: 0 });
  const touch = useRef(null);
  const stage = useRef(null);
  const chapterMenu = useRef(null);
  const wheelDelta = useRef(0);
  const gestureTimer = useRef(null);
  const wheelLockUntil = useRef(0);
  const lastWheelTime = useRef(0);
  const lastWheelAbsDelta = useRef(0);
  const gestureConsumed = useRef(false);
  const [idle, setIdle] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const reduced = useReducedMotion();
  const travel = useSpring(0, SPRING);
  const tiltX = useSpring(0, SPRING);
  const tiltY = useSpring(0, SPRING);
  const trailX = useTransform(tiltX, (value) => value * -.55);
  const trailY = useTransform(() => tiltY.get() * -.55 - travel.get() * 96);
  const frameOpacity = useTransform(travel, (value) => Math.min(.9, Math.abs(value) * 1.25));
  const forwardOpacity = useTransform(travel, (value) => value > 0 ? 1 : 0);
  const reverseOpacity = useTransform(travel, (value) => value < 0 ? 1 : 0);
  const slides = useMemo(() => styleStory(storySlides(wrap), wrap.username, wrap.year), [wrap]);
  const last = slides.length - 1;
  const scene = slides[index];
  const art = artOf(scene);
  const palette = cardPalettes[art ? "Volt" : scene.palette];
  const confettiColors = useMemo(() => [palette[2], palette[3], palette[4], palette[1]], [palette]);
  const confetti = index === last ? "both" : CONFETTI[scene.chapter];
  const cardDesign = scene.cardDesign ?? scene.type;
  const Card = recapCards[cardDesign];
  const [ground, ink, pop, flare, glow] = palette;
  const byId = new Map(wrap.receipts.map((receipt) => [receipt.id, receipt]));
  const evidence = scene.receiptIds.map((id) => byId.get(id)).filter(Boolean);
  const progress = useTransform(travel, (value) => Math.min(1, Math.abs(value)));
  const canTurn = (step) => step > 0
    ? index < last || beat < (LAST_OCTOBER_BEAT[scene.octoberRun?.kind] ?? 0)
    : index > 0 || beat > 0;
  const settleTravel = useCallback(() => {
    clearTimeout(gestureTimer.current);
    travel.set(0);
  }, [travel]);

  useEffect(() => () => clearTimeout(gestureTimer.current), []);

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
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName) || event.target?.closest?.("details[open]")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown" && event.key !== "PageUp" && event.key !== "PageDown") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  useEffect(() => {
    if (!reduced && (nav > 0 || beat > 0 || direction < 0)) {
      travel.jump(direction);
      travel.set(0);
    }
  }, [nav, beat, direction, reduced, travel]);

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

  useGSAP(() => {
    const incoming = stage.current?.querySelector(`[data-scene-id="${scene.id}"] [data-scene-content]`);
    if (!incoming || nav > 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from(incoming, { y: 8, opacity: 0, duration: 0.34, ease: "power3.out" });
  }, { dependencies: [scene.id, nav], revertOnUpdate: true });

  function jumpToScene(index) {
    settleTravel();
    setPosition((position) => ({
      index, beat: 0, direction: index < position.index ? -1 : 1,
      nav: index === position.index ? position.nav : position.nav + 1,
    }));
  }

  function closeChapterMenu() {
    chapterMenu.current.open = false;
    chapterMenu.current.querySelector("summary").focus();
  }

  const neutral = () => { tiltX.set(0); tiltY.set(0); };
  const setTravel = (step, fraction) => {
    if (!reduced && canTurn(step)) travel.set(step * Math.min(0.85, fraction));
  };
  const content = <div className={styles.content}>
    {scene.date && <p className={styles.momentDate}>{scene.date}</p>}
    <h3 className={styles.headline}>
      <SlideHeadline id={scene.id} chapter={scene.chapter} text={scene.text} ink={ink} pop={pop} flare={flare} reduced={Boolean(reduced)} />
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
  const sceneBody = index === last ? <ShareCard wrap={wrap} demo={demo} />
    : scene.stat ? <WrapStats scene={scene} reduced={reduced} />
    : scene.octoberRun ? <OctoberChapter scene={scene} year={wrap.year} beat={beat} reduced={reduced} />
      : art ? <div className={styles.heroCopy}>{content}</div>
        : <Card scene={scene} activity={wrap.activity} colors={palette} reduced={reduced}>{content}</Card>;

  return (
    <ClickSpark sparkColor={pop} sparkSize={14} sparkRadius={28} sparkCount={8} duration={460} disabled={Boolean(reduced)}>
    <section className={styles.player} style={{ "--ground": ground, "--ink": ink, "--pop": pop, "--flare": flare, "--glow": glow }} aria-label="Your year in scenes">
      <div className={styles.header}>{header}</div>
      <nav className={styles.progress} aria-label="Jump to a scene">
        <span className={styles.progressCount} aria-hidden="true">
          <ShinyText key={index} text={`${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`}
            color={ink} shineColor={pop} trigger="view" speed={0.8} disabled={Boolean(reduced)} />
        </span>
        {!reduced && <motion.span aria-hidden="true" className={styles.turnProgress}
          style={{ scaleX: progress, opacity: frameOpacity }} />}
        <span className="sr-only" role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={slides.length}
          aria-valuenow={index + 1} aria-valuetext={`Scene ${index + 1} of ${slides.length}`} />
        {slides.map((slide, n) => (
          <button key={slide.id} type="button" aria-label={`Go to scene ${n + 1}`}
            aria-current={n === index ? "step" : undefined} disabled={last === 0}
            data-state={n === index ? "current" : n < index ? "done" : "todo"}
            onClick={() => jumpToScene(n)} />
        ))}
      </nav>

      <details ref={chapterMenu} className={styles.chapterMenu}
        onToggle={(event) => setChaptersOpen(event.currentTarget.open)} onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.preventDefault();
        closeChapterMenu();
      }}>
        <summary><List size={17} aria-hidden="true" /> Chapters</summary>
        {chaptersOpen && <ol aria-label="Story chapters">
          {slides.map((slide, n) => (
            <li key={slide.id}>
              <button type="button" aria-current={n === index ? "step" : undefined} onClick={() => {
                jumpToScene(n);
                closeChapterMenu();
              }}>
                <span aria-hidden="true">{String(n + 1).padStart(2, "0")}</span>
                <span>{n === last ? "Share card" : slide.text ?? "Opening"}</span>
              </button>
            </li>
          ))}
        </ol>}
      </details>

      <div ref={stage} className={styles.stage} aria-live="polite"
        onWheel={(event) => {
          if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
          const step = Math.sign(event.deltaY);
          if (!canTurn(step) || canScrollScene(event.currentTarget, scene.id, step)) {
            wheelDelta.current = 0;
            settleTravel();
            return;
          }
          const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? event.currentTarget.clientHeight : 1);
          const now = Date.now();
          const absDelta = Math.abs(delta);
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
          wheelDelta.current = Math.sign(wheelDelta.current) === step ? wheelDelta.current + delta : delta;
          if (Math.abs(wheelDelta.current) < WHEEL_THRESHOLD) {
            setTravel(step, Math.abs(wheelDelta.current) / WHEEL_THRESHOLD);
            clearTimeout(gestureTimer.current);
            gestureTimer.current = setTimeout(settleTravel, WHEEL_GESTURE_GAP_MS);
            return;
          }
          clearTimeout(gestureTimer.current);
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
          settleTravel();
          touch.current = event.touches.length === 1 && !event.target.closest("a, button, input, select")
            ? { x: event.touches[0].clientX, y: event.touches[0].clientY, native: false } : null;
        }}
        onTouchMove={(event) => {
          const start = touch.current;
          if (!start || start.native) return;
          if (event.touches.length !== 1) {
            touch.current = null;
            settleTravel();
            return;
          }
          const dx = event.touches[0].clientX - start.x;
          const dy = start.y - event.touches[0].clientY;
          if (Math.abs(dy) <= Math.abs(dx)) return;
          const step = Math.sign(dy);
          if (canScrollScene(event.currentTarget, scene.id, step)) {
            start.native = true;
            settleTravel();
            return;
          }
          setTravel(step, Math.abs(dy) / 150);
        }}
        onTouchCancel={() => { touch.current = null; settleTravel(); }}
        onTouchEnd={(event) => {
          const start = touch.current;
          touch.current = null;
          settleTravel();
          if (!start || start.native || event.touches.length) return;
          const dx = event.changedTouches[0].clientX - start.x;
          const dy = start.y - event.changedTouches[0].clientY;
          if (Math.abs(dy) < TOUCH_THRESHOLD || Math.abs(dy) <= Math.abs(dx)) return;
          const step = Math.sign(dy);
          if (!canScrollScene(event.currentTarget, scene.id, step)) move(step);
        }}>
        <AnimatePresence initial={false} custom={direction} mode="sync">
          <ReelScene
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
            data-card-design={scene.octoberRun || scene.stat || art ? undefined : cardDesign}>
            <div className={styles.backdrop} aria-hidden="true">
              <motion.div className={styles.depth} style={reduced ? undefined : { x: trailX, y: trailY }}>
                <WrappedSlideBackdrop chapter={scene.chapter} slideId={scene.id} ground={ground} pop={pop} flare={flare}
                  reduced={Boolean(reduced)} feature={Boolean(art)} />
              </motion.div>
            </div>
            <div className={styles.sceneSurface} data-scene-content>{sceneBody}</div>
          </ReelScene>
        </AnimatePresence>
        {!reduced && (
          <motion.div className={styles.turnOverlay} data-reel-archive aria-hidden="true" style={{ "--turn": travel, opacity: frameOpacity }}>
            {[[1, forwardOpacity], [-1, reverseOpacity]].map(([step, opacity]) => (
              <motion.div key={step} className={styles.turnFrames} style={{ opacity }}>
                {[index + step, index, index - step].map((pos, idx) => {
                  const clamped = Math.max(0, Math.min(last, pos));
                  return <span key={`${step}-${idx}-${clamped}`}>{String(clamped + 1).padStart(2, "0")}</span>;
                })}
              </motion.div>
            ))}
          </motion.div>
        )}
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
              transition={reduced ? undefined : { duration: 1.35, repeat: 1, ease: "easeInOut" }}>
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
                Scroll or swipe to continue
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
    </ClickSpark>
  );
}
