"use client";

import { useEffect, useRef, useState } from "react";
import { Award, BookOpen, Compass, Layers, Mountain, Radio, RotateCcw, Sparkles, Terminal, Ticket as TicketIcon } from "lucide-react";
import { motion } from "motion/react";
import ExpeditionTerrain from "./ExpeditionTerrain.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import TiltedCard from "./reactbits/TiltedCard.jsx";
import styles from "./RecapCards.module.css";

// A leap year can touch 54 Monday-based weeks, including partial boundary weeks.
const weekSlots = Array.from({ length: 54 }, (_, index) => index);
const routes = [
  "M25 185H108L163 126H215L262 78H356",
  "M25 185H108L163 126H215L278 185H356",
  "M25 185H108L175 231H252L297 146H356",
];

function OrbitCard({ children, colors, reduced }) {
  const [rotation, setRotation] = useState(0);
  return (
    <div className={styles.orbitCard}>
      <SpotlightCard className={styles.orbitDisplay} theme="dark" spotlightColor="#d9f875" intensity={0.2} borderGlow={0.75} grain={0.18}>
        <motion.div
          className={styles.orbitAssembly}
          animate={{ rotate: rotation * 45 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 135, damping: 16 }}
          aria-hidden="true"
        >
          <div className={styles.orbitDisc}>
            <Compass strokeWidth={0.7} />
          </div>
          {!reduced && <ExpeditionTerrain colors={colors} />}
        </motion.div>
        <button className={styles.action} type="button" onClick={() => setRotation((value) => value + 1)}>
          <RotateCcw /> Rotate compass
        </button>
      </SpotlightCard>
      {children}
    </div>
  );
}

function HeatmapCard({ children, activity, reduced }) {
  const [inverted, setInverted] = useState(false);
  const active = activity?.activeWeeks;
  return (
    <div className={styles.heatmapCard}>
      {children}
      <SpotlightCard className={styles.weekPanel} theme="dark" spotlightColor="#d9f875" intensity={0.18} borderGlow={0.7} grain={0.16}>
        <div className={styles.weekGrid} data-inverted={inverted} aria-hidden="true">
          {weekSlots.map((week) => (
            <motion.i
              key={week}
              data-active={week < (active ?? 0)}
              initial={reduced ? false : { scale: 0.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={reduced ? { duration: 0 } : { delay: week * 0.012, duration: 0.34 }}
            />
          ))}
        </div>
        <div className={styles.legend}>
          <span>{active == null ? "Weekly breakdown unavailable" : `${active} observed active weeks`}</span>
          <button className={styles.action} type="button" aria-pressed={inverted} onClick={() => setInverted((value) => !value)}>
            <Layers /> Invert tiles
          </button>
        </div>
      </SpotlightCard>
    </div>
  );
}

function SummitCard({ children, reduced }) {
  const [layer, setLayer] = useState(0);
  return (
    <SpotlightCard className={styles.summitCard} theme="dark" spotlightColor="#ff785c" intensity={0.2} borderGlow={0.68} grain={0.18}>
      <div className={styles.ridges}>
        <motion.div
          aria-hidden="true"
          initial={reduced ? false : { y: 45, opacity: 0.3 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.65 }}
        >
          <span />
          <span />
          <span style={{ "--offset": `${layer * 9}%` }} />
        </motion.div>
        <button className={styles.action} type="button" onClick={() => setLayer((value) => (value + 1) % 3)}>
          <Mountain /> Shift terrain
        </button>
      </div>
      {children}
    </SpotlightCard>
  );
}

function TerminalCard({ children, scene, reduced }) {
  const [showDetails, setShowDetails] = useState(false);
  return (
    <SpotlightCard className={styles.terminalCard} theme="dark" spotlightColor="#a1a2f7" intensity={0.22} borderGlow={0.75} grain={0.16}>
      <div className={styles.terminalBar}>
        <Terminal aria-hidden="true" />
        <span>2026Wrapped · github-wrap</span>
        <i />
        <i />
        <i />
      </div>
      <motion.div
        className={styles.terminalBody}
        initial={reduced ? false : { clipPath: "inset(0 0 95% 0)" }}
        animate={{ clipPath: "inset(0 0 0% 0)" }}
        transition={{ duration: reduced ? 0 : 0.6 }}
      >
        {children}
      </motion.div>
      <div className={styles.command}>
        <button
          className={styles.action}
          aria-expanded={showDetails}
          aria-controls="terminal-meta"
          type="button"
          onClick={() => setShowDetails((value) => !value)}
        >
          Show scene metadata
        </button>
        {showDetails && (
          <output id="terminal-meta">
            {scene.chapter} / {scene.receiptIds.length} receipt links
          </output>
        )}
      </div>
    </SpotlightCard>
  );
}

function SignalCard({ children, reduced }) {
  const [signal, setSignal] = useState(0);
  return (
    <div className={styles.signalCard}>
      <SpotlightCard className={styles.radar} theme="dark" spotlightColor="#71e6d8" intensity={0.22} borderGlow={0.75} grain={0.14}>
        <motion.div
          key={signal}
          className={styles.sweep}
          aria-hidden="true"
          initial={reduced ? false : { rotate: 0, opacity: 0.8 }}
          animate={{ rotate: 270 + signal * 30, opacity: 0.35 }}
          transition={{ duration: reduced ? 0 : 1.35, ease: "easeOut" }}
        />
        <Radio aria-hidden="true" />
        <button className={styles.action} type="button" onClick={() => setSignal((value) => (value + 1) % 4)}>
          <Radio /> Sweep radar
        </button>
      </SpotlightCard>
      {children}
    </div>
  );
}

function TicketCard({ children, scene, reduced }) {
  const ticket = useRef(null);
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    if (reduced || folded) return undefined;
    let cancelled = false;
    let context;
    import("gsap")
      .then(({ gsap }) => {
        if (cancelled) return;
        context = gsap.context(() => {
          gsap
            .timeline()
            .from("[data-stub]", { x: 32, opacity: 0, duration: 0.42 })
            .from("[data-ticket-mark]", { scaleY: 0.1, stagger: 0.045, duration: 0.28 }, "-=.25");
        }, ticket.current);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      context?.revert();
    };
  }, [folded, reduced]);

  return (
    <SpotlightCard className={styles.ticketShell} theme="dark" spotlightColor="#f5ce6b" intensity={0.18} borderGlow={0.7} grain={0.18}>
      <div ref={ticket} className={styles.ticketCard} data-folded={folded}>
        {children}
        <aside className={styles.stub} data-stub>
          <TicketIcon aria-hidden="true" />
          <span>{scene.date ?? "2026Wrapped"}</span>
          <div className={styles.barcode} aria-hidden="true">
            {[2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 4].map((width, i) => (
              <i key={i} data-ticket-mark style={{ "--width": width }} />
            ))}
          </div>
          <button className={styles.action} type="button" aria-pressed={folded} onClick={() => setFolded((value) => !value)}>
            Fold stub
          </button>
        </aside>
      </div>
    </SpotlightCard>
  );
}

function BlueprintCard({ children, reduced }) {
  const [route, setRoute] = useState(0);
  return (
    <div className={styles.blueprintCard}>
      {children}
      <SpotlightCard className={styles.routeMap} theme="dark" spotlightColor="#a1a2f7" intensity={0.2} borderGlow={0.7} grain={0.14}>
        <svg viewBox="0 0 380 260" aria-hidden="true">
          <path d={routes.join(" ")} stroke="currentColor" strokeOpacity=".22" strokeWidth="2" fill="none" />
          <motion.path
            key={route}
            d={routes[route]}
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: reduced ? 0 : 0.85 }}
          />
          <rect x="15" y="175" width="20" height="20" fill="currentColor" />
        </svg>
        <button className={styles.action} type="button" onClick={() => setRoute((value) => (value + 1) % routes.length)}>
          <Compass /> Change route
        </button>
      </SpotlightCard>
    </div>
  );
}

function FieldNotesCard({ children, scene, reduced }) {
  const [bookmark, setBookmark] = useState(false);
  return (
    <SpotlightCard className={styles.notesShell} theme="dark" spotlightColor="#ffb3b7" intensity={0.18} borderGlow={0.68} grain={0.18}>
      <div className={styles.notesCard}>
        <motion.div
          className={styles.notebook}
          initial={reduced ? false : { rotateY: -18 }}
          animate={{ rotateY: 0 }}
          transition={{ duration: reduced ? 0 : 0.5 }}
        >
          {children}
        </motion.div>
        <aside className={styles.notebookMargin}>
          <BookOpen aria-hidden="true" />
          <button className={styles.action} type="button" aria-pressed={bookmark} onClick={() => setBookmark((value) => !value)}>
            Mark this page
          </button>
          {bookmark && <span>{scene.date ? `Marked ${scene.date}` : "Page marked"}</span>}
        </aside>
      </div>
    </SpotlightCard>
  );
}

function MedalCard({ children, reduced }) {
  const [replay, setReplay] = useState(0);
  const medal = useRef(null);
  useEffect(() => {
    if (reduced) return undefined;
    let cancelled = false;
    let context;
    import("gsap")
      .then(({ gsap }) => {
        if (cancelled) return;
        context = gsap.context(() => {
          gsap
            .timeline()
            .from("[data-badge]", { scale: 0.5, rotation: -24, opacity: 0, duration: 0.7, ease: "back.out(1.6)" })
            .from("[data-rays]", { scale: 0.55, rotation: 20, opacity: 0, duration: 0.65, ease: "power2.out" }, "-=.42");
        }, medal.current);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      context?.revert();
    };
  }, [replay, reduced]);

  return (
    <SpotlightCard className={styles.medalShell} theme="dark" spotlightColor="#d9f875" intensity={0.22} borderGlow={0.75} grain={0.18}>
      <div ref={medal} className={styles.medalCard}>
        <div className={styles.medalCopy}>
          {children}
          {!reduced && (
            <button className={styles.action} type="button" onClick={() => setReplay((value) => value + 1)}>
              <Award /> Animate badge
            </button>
          )}
        </div>
        <TiltedCard
          containerWidth="min(100%, clamp(10rem, 44vmin, 23rem))"
          containerHeight="clamp(10rem, 44vmin, 23rem)"
          imageWidth="100%"
          imageHeight="100%"
          rotateAmplitude={14}
          glare={0.55}
          glareColor="#d9f875"
          showTooltip={false}
          intro={false}
        >
          <div className={styles.medalDisplay} aria-hidden="true">
            <span data-rays />
            <div className={styles.medalFace} data-badge>
              <Award strokeWidth={1.35} />
            </div>
          </div>
        </TiltedCard>
      </div>
    </SpotlightCard>
  );
}

function AuroraCard({ children, reduced }) {
  const [light, setLight] = useState(0);
  return (
    <SpotlightCard className={styles.auroraCard} theme="dark" spotlightColor="#d9f875" intensity={0.22} borderGlow={0.72} grain={0.18}>
      <div className={styles.auroraSky} data-light={light} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      {children}
      <motion.button
        className={styles.action}
        type="button"
        whileTap={reduced ? undefined : { scale: 0.94 }}
        onClick={() => setLight((value) => (value + 1) % 3)}
      >
        <Sparkles /> Shift light
      </motion.button>
    </SpotlightCard>
  );
}

export const recapCards = {
  orbit: OrbitCard,
  heatmap: HeatmapCard,
  summit: SummitCard,
  terminal: TerminalCard,
  signal: SignalCard,
  ticket: TicketCard,
  blueprint: BlueprintCard,
  "field-notes": FieldNotesCard,
  medal: MedalCard,
  aurora: AuroraCard,
};
