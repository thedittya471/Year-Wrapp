"use client";

import { useEffect, useRef, useState } from "react";
import { Award, BookOpen, Compass, Layers, Mountain, Radio, RotateCcw, Sparkles, Terminal, Ticket as TicketIcon } from "lucide-react";
import { motion } from "motion/react";
import ExpeditionTerrain from "./ExpeditionTerrain.jsx";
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
  return <div className={styles.orbitCard}>
    <div className={styles.orbitDisplay}>
      <motion.div className={styles.orbitAssembly} animate={{ rotate: rotation * 45 }}
        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 135, damping: 16 }} aria-hidden="true">
        <div className={styles.orbitDisc}><Compass strokeWidth={.7} /></div>
        {!reduced && <ExpeditionTerrain colors={colors} />}
      </motion.div>
      <button className={styles.action} type="button" onClick={() => setRotation((value) => value + 1)}><RotateCcw /> Rotate compass</button>
    </div>
    {children}
  </div>;
}

function HeatmapCard({ children, activity, reduced }) {
  const [inverted, setInverted] = useState(false);
  const active = activity?.activeWeeks;
  return <div className={styles.heatmapCard}>
    {children}
    <div className={styles.weekPanel}>
      <div className={styles.weekGrid} data-inverted={inverted} aria-hidden="true">
        {weekSlots.map((week) => <motion.i key={week} data-active={week < (active ?? 0)}
          initial={reduced ? false : { scale: .2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={reduced ? { duration: 0 } : { delay: week * .012, duration: .34 }} />)}
      </div>
      <div className={styles.legend}>
        <span>{active == null ? "Weekly breakdown unavailable" : `${active} observed active weeks`}</span>
        <button className={styles.action} type="button" aria-pressed={inverted} onClick={() => setInverted((value) => !value)}><Layers /> Invert tiles</button>
      </div>
    </div>
  </div>;
}

function SummitCard({ children, reduced }) {
  const [layer, setLayer] = useState(0);
  return <div className={styles.summitCard}>
    <div className={styles.ridges}>
      <motion.div aria-hidden="true" initial={reduced ? false : { y: 45, opacity: .3 }}
        animate={{ y: 0, opacity: 1 }} transition={{ duration: reduced ? 0 : .65 }}>
        <span /><span /><span style={{ "--offset": `${layer * 9}%` }} />
      </motion.div>
      <button className={styles.action} type="button" onClick={() => setLayer((value) => (value + 1) % 3)}><Mountain /> Shift terrain</button>
    </div>
    {children}
  </div>;
}

function TerminalCard({ children, scene, reduced }) {
  const [showDetails, setShowDetails] = useState(false);
  return <div className={styles.terminalCard}>
    <div className={styles.terminalBar}><Terminal aria-hidden="true" /><span>github-wrap</span><i /><i /><i /></div>
    <motion.div className={styles.terminalBody} initial={reduced ? false : { clipPath: "inset(0 0 95% 0)" }}
      animate={{ clipPath: "inset(0 0 0% 0)" }} transition={{ duration: reduced ? 0 : .6 }}>
      {children}
    </motion.div>
    <div className={styles.command}>
      <button className={styles.action} aria-expanded={showDetails} aria-controls="terminal-meta" type="button" onClick={() => setShowDetails((value) => !value)}>Show scene metadata</button>
      {showDetails && <output id="terminal-meta">{scene.chapter} / {scene.receiptIds.length} receipt links</output>}
    </div>
  </div>;
}

function SignalCard({ children, reduced }) {
  const [signal, setSignal] = useState(0);
  return <div className={styles.signalCard}>
    <div className={styles.radar}>
      <motion.div key={signal} className={styles.sweep} aria-hidden="true"
        initial={reduced ? false : { rotate: 0, opacity: .8 }} animate={{ rotate: 270 + signal * 30, opacity: .35 }}
        transition={{ duration: reduced ? 0 : 1.35, ease: "easeOut" }} />
      <Radio aria-hidden="true" />
      <button className={styles.action} type="button" onClick={() => setSignal((value) => (value + 1) % 4)}><Radio /> Sweep radar</button>
    </div>
    {children}
  </div>;
}

function TicketCard({ children, scene, reduced }) {
  const ticket = useRef(null);
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    if (reduced || folded) return;
    let cancelled = false;
    let context;
    import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      context = gsap.context(() => {
        gsap.timeline().from("[data-stub]", { x: 32, opacity: 0, duration: .42 })
          .from("[data-ticket-mark]", { scaleY: .1, stagger: .045, duration: .28 }, "-=.25");
      }, ticket.current);
    }).catch(() => {});
    return () => { cancelled = true; context?.revert(); };
  }, [folded, reduced]);
  return <div ref={ticket} className={styles.ticketCard} data-folded={folded}>
    {children}
    <aside className={styles.stub} data-stub>
      <TicketIcon aria-hidden="true" />
      <span>{scene.date ?? "GitHub Wrap"}</span>
      <div className={styles.barcode} aria-hidden="true">{[2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 4].map((width, i) => <i key={i} data-ticket-mark style={{ "--width": width }} />)}</div>
      <button className={styles.action} type="button" aria-pressed={folded} onClick={() => setFolded((value) => !value)}>Fold stub</button>
    </aside>
  </div>;
}

function BlueprintCard({ children, reduced }) {
  const [route, setRoute] = useState(0);
  return <div className={styles.blueprintCard}>
    {children}
    <div className={styles.routeMap}>
      <svg viewBox="0 0 380 260" aria-hidden="true">
        <path d={routes.join(" ")} stroke="currentColor" strokeOpacity=".22" strokeWidth="2" fill="none" />
        <motion.path key={route} d={routes[route]} stroke="currentColor" strokeWidth="5" strokeLinecap="round" fill="none"
          initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduced ? 0 : .85 }} />
        <rect x="15" y="175" width="20" height="20" fill="currentColor" />
      </svg>
      <button className={styles.action} type="button" onClick={() => setRoute((value) => (value + 1) % routes.length)}><Compass /> Change route</button>
    </div>
  </div>;
}

function FieldNotesCard({ children, scene, reduced }) {
  const [bookmark, setBookmark] = useState(false);
  return <div className={styles.notesCard}>
    <motion.div className={styles.notebook} initial={reduced ? false : { rotateY: -18 }} animate={{ rotateY: 0 }}
      transition={{ duration: reduced ? 0 : .5 }}>
      {children}
    </motion.div>
    <aside className={styles.notebookMargin}>
      <BookOpen aria-hidden="true" />
      <button className={styles.action} type="button" aria-pressed={bookmark} onClick={() => setBookmark((value) => !value)}>Mark this page</button>
      {bookmark && <span>{scene.date ? `Marked ${scene.date}` : "Page marked"}</span>}
    </aside>
  </div>;
}

function MedalCard({ children, reduced }) {
  const [replay, setReplay] = useState(0);
  const medal = useRef(null);
  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let context;
    import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      context = gsap.context(() => {
        gsap.timeline().from("[data-badge]", { scale: .5, rotation: -24, opacity: 0, duration: .7, ease: "back.out(1.6)" })
          .from("[data-rays]", { scale: .55, rotation: 20, opacity: 0, duration: .65, ease: "power2.out" }, "-=.42");
      }, medal.current);
    }).catch(() => {});
    return () => { cancelled = true; context?.revert(); };
  }, [replay, reduced]);
  return <div ref={medal} className={styles.medalCard}>
    <div className={styles.medalDisplay} aria-hidden="true"><span data-rays /><Award data-badge strokeWidth={1.15} /></div>
    {children}
    {!reduced && <button className={styles.action} type="button" onClick={() => setReplay((value) => value + 1)}><Award /> Animate badge</button>}
  </div>;
}

function AuroraCard({ children, reduced }) {
  const [light, setLight] = useState(0);
  return <div className={styles.auroraCard}>
    <div className={styles.auroraSky} data-light={light} aria-hidden="true"><i /><i /><i /></div>
    {children}
    <motion.button className={styles.action} type="button" whileTap={reduced ? undefined : { scale: .94 }}
      onClick={() => setLight((value) => (value + 1) % 3)}><Sparkles /> Shift light</motion.button>
  </div>;
}

export const recapCards = {
  orbit: OrbitCard, heatmap: HeatmapCard, summit: SummitCard, terminal: TerminalCard,
  signal: SignalCard, ticket: TicketCard, blueprint: BlueprintCard, "field-notes": FieldNotesCard,
  medal: MedalCard, aurora: AuroraCard,
};
