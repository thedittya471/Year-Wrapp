"use client";

import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Code2, Download, Flame, GitCommitHorizontal, GitFork, UserRound } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { createLookup } from "../lib/wrap-api.js";
import PendingScreen from "./PendingScreen.jsx";
import AnimatedContent from "./reactbits/AnimatedContent.jsx";
import Aurora from "./reactbits/Aurora.jsx";
import BorderGlow from "./reactbits/BorderGlow.jsx";
import CardSwap from "./reactbits/CardSwap.jsx";
import DecryptedText from "./reactbits/DecryptedText.jsx";
import FloatingLines from "./reactbits/FloatingLines.jsx";
import ScrollFloat from "./reactbits/ScrollFloat.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import Threads from "./reactbits/Threads.jsx";
import WrappedCardPack from "./WrappedCardPack.jsx";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const PartyExperience = lazy(() => import("./PartyExperience.jsx"));
const StoryPlayer = lazy(() => import("./StoryPlayer.jsx"));

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
const DEMO = process.env.NEXT_PUBLIC_WRAP_DEMO === "1";

const SAMPLE_CARDS = [
  {
    id: "repeat-builder",
    tab: "Builder",
    handle: "@meera-builds",
    title: "The Repeat Builder",
    metricLabel: "Top project",
    metricValue: "campus-map",
    secondLabel: "Peak month",
    secondValue: "Sep",
    code: "01",
  },
  {
    id: "made-credits",
    tab: "Credits",
    handle: "@meera-builds",
    title: "Made the Credits",
    metricLabel: "Merged pull request",
    metricValue: "docs-project",
    secondLabel: "Landed on",
    secondValue: "Oct 11, 2026",
    code: "02",
  },
  {
    id: "toolkit",
    tab: "Toolkit",
    handle: "@one-commit",
    title: "Your Toolkit",
    metricLabel: "Rank 1 language",
    metricValue: "TypeScript",
    secondLabel: "Edition",
    secondValue: "2026 Wrap",
    code: "03",
  },
];

const CHAPTER_DECK = [
  { name: "profile/opening", detail: "Opens with your GitHub handle, avatar, and edition year." },
  { name: "calendar/streak", detail: "Maps your longest run, peak weekday, and busiest month." },
  { name: "repos/languages", detail: "Ranks your top five languages and total public stars." },
  { name: "export/poster", detail: "Renders a 1080 × 1920 PNG summary locally on your device." },
];

const EXAMPLE_STATS = [
  { label: "Longest streak", icon: Flame, tone: "lime", detail: "The longest run of consecutive days on your GitHub calendar.", sample: "3", unit: "days" },
  { label: "Busiest weekday", icon: CalendarDays, tone: "periwinkle", detail: "The day of the week you contributed most.", sample: "Wed", unit: "weekday" },
  { label: "Busiest month", icon: GitCommitHorizontal, tone: "coral", detail: "The month with the most contributions in your year.", sample: "Sep", unit: "month" },
];

const CHAPTER_LIST = [
  { name: "GitHub profile", icon: UserRound, detail: "Open with your GitHub name and avatar." },
  { name: "Contribution calendar", icon: GitCommitHorizontal, detail: "See your contributions, longest streak, and busiest days." },
  { name: "Repository stats", icon: Code2, detail: "Find your top five languages by code size and total public repo stars." },
  { name: "Share card", icon: Download, detail: "Download or share a 1080 × 1920 PNG summary." },
];

const HOW_IT_WORKS = [
  {
    icon: "commit",
    title: "GitHub calendar totals",
    body: "Counts the contributions GitHub credits to your profile for the selected year.",
  },
  {
    icon: "download",
    title: "Public repository totals",
    body: "Counts language bytes in public, non-forked repositories you pushed to that year. Stars are counted across your public repositories.",
  },
];

const retryTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function recallEmptyWorkshop(state) {
  if (state.status !== "ready") return state;
  const { wrap } = state;
  const key = `wrap-empty:${wrap.username.toLowerCase()}:${wrap.year}`;
  try {
    if (wrap.scenes[0].emptyWorkshop) localStorage.setItem(key, "1");
    if (wrap.activity?.counts?.repo_created > 0 && localStorage.getItem(key) === "1") {
      const [first, ...rest] = wrap.scenes;
      const callback = {
        id: "spider-return", visual: "desk", receiptIds: rest[0]?.receiptIds.slice(0, 1) ?? [],
        text: "Bro, the spider finally has something to review.",
        caption: "Last time the desk was empty. Now there’s a public project on the monitor.",
      };
      return { ...state, wrap: { ...wrap, scenes: first.octoberRun
        ? [first, callback, ...rest] : [callback, ...rest] } };
    }
  } catch {
    return state;
  }
  return state;
}

export default function WrapExperience() {
  const [input, setInput] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [partyCode, setPartyCode] = useState(null);
  const field = useRef(null);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("party");
    if (code) setPartyCode(code.toUpperCase());
  }, []);
  const showWrap = useRef(null);
  const restoreFocus = useRef(false);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, recap: true, onState: (next) => {
    setState(recallEmptyWorkshop(next));
  } }), []);
  useEffect(() => () => lookup.cancel(), [lookup]);
  useEffect(() => {
    if (restoreFocus.current || state.status === "error") {
      (field.current ?? showWrap.current)?.focus();
      restoreFocus.current = false;
    }
  }, [state.status]);

  const launch = useRef(null);
  const lenis = useRef(null);
  const isLanding = !partyCode && (state.status === "idle" || state.status === "error");
  useGSAP(() => {
    if (!isLanding) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      if (state.status === "idle") {
        gsap.from("[data-launch-enter]", {
          y: 18, opacity: 0, duration: 0.56, stagger: 0.06, ease: "power3.out",
        });
      }
      const scroll = new Lenis({ lerp: 0.09, smoothWheel: true, anchors: true });
      scroll.on("scroll", ScrollTrigger.update);
      const tick = (time) => scroll.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      gsap.to("[data-scroll-progress]", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { trigger: launch.current, start: "top top", end: "bottom bottom", scrub: true },
      });

      gsap.to("[data-hero-stage]", {
        y: -28,
        ease: "none",
        scrollTrigger: { trigger: "#wrap-lookup", start: "top top", end: "bottom top", scrub: 0.6 },
      });

      gsap.utils.toArray("[data-chapter-row]").forEach((row) => {
        ScrollTrigger.create({
          trigger: row,
          start: "top 62%",
          end: "bottom 38%",
          toggleClass: { targets: row, className: "is-active" },
        });
      });

      const flowPaths = gsap.utils.toArray("[data-flow-line]");
      flowPaths.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
      });

      const flowTl = gsap.timeline({
        scrollTrigger: {
          trigger: "#how-it-works",
          start: "top 74%",
          end: "center 44%",
          scrub: 0.65,
        },
      });

      flowTl
        .fromTo("[data-flow-node='1'], [data-flow-node='2']",
          { y: 18, opacity: 0.35, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.35, stagger: 0.08, ease: "power2.out" })
        .to("[data-flow-line='in']", { strokeDashoffset: 0, duration: 0.45, ease: "none" })
        .fromTo("[data-flow-node='3']",
          { y: 18, opacity: 0.35, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.32, ease: "power2.out" })
        .to("[data-flow-line='out']", { strokeDashoffset: 0, duration: 0.38, ease: "none" })
        .fromTo("[data-flow-node='4']",
          { y: 18, opacity: 0.35, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.32, ease: "power2.out" });

      lenis.current = scroll;
      return () => {
        lenis.current = null;
        gsap.ticker.remove(tick);
        scroll.destroy();
      };
    });
    return () => media.revert();
  }, { scope: launch, dependencies: [isLanding, state.status], revertOnUpdate: true });

  function goBack() {
    lookup.cancel();
    restoreFocus.current = true;
    setState({ status: "idle" });
  }

  function focusLookup(event) {
    if (field.current) {
      event.preventDefault();
      if (lenis.current) lenis.current.scrollTo(field.current);
      field.current.focus({ preventScroll: Boolean(lenis.current) });
    }
  }

  if (partyCode) {
    return (
      <Suspense fallback={<PendingScreen title="Opening your party…" />}>
        <PartyExperience initialCode={partyCode} />
      </Suspense>
    );
  }

  if (state.status === "loading") {
    return <PendingScreen title="Mapping your year." detail={`Fetching public GitHub activity for @${state.username.replace(/^@/, "")}.`} onCancel={goBack} />;
  }

  if (state.status === "ready") {
    const { wrap } = state;
    return (
      <Suspense fallback={<PendingScreen title="Opening your Wrap…" onCancel={goBack} />}>
        <Result wrap={wrap} onYear={(year) => lookup.submit(wrap.username, year)} />
      </Suspense>
    );
  }

  const error = state.status === "error" ? state.error : null;
  const fieldError = error?.field === "username" ? error : null;
  const errorMessage = error?.kind === "offline"
    ? "You seem to be offline, or the server is unreachable. Check your connection and try again."
    : error?.message;

  return (
    <div ref={launch} className="launch">
      <a href="#username" className="wrap-skip" onClick={focusLookup}>Skip to lookup</a>
      <header className="launch-header nav">
        <div className="launch-scroll-rail" aria-hidden="true">
          <span className="launch-scroll-fill" data-scroll-progress />
        </div>
        <div className="launch-container launch-nav wrap">
          <span className="launch-wordmark nav__logo">
            <GitFork aria-hidden="true" />
            <span>GitHub Wrap</span>
          </span>
          <nav className="launch-nav-links nav__actions" aria-label="Main navigation">
            <a href="#inside-wrap">What’s inside</a>
            <a href="/party">Wrapped Party <ArrowRight size={14} aria-hidden="true" /></a>
          </nav>
        </div>
      </header>

      <main>
        <section className="launch-hero hero" id="wrap-lookup" aria-labelledby="launch-heading" data-enter>
          <div className="launch-hero-bg" aria-hidden="true">
            <Aurora
              colorStops={["#d9f875", "#a1a2f7", "#141512"]}
              amplitude={0.85}
              blend={0.55}
              speed={0.45}
              height={0.55}
              glow={0.5}
              brightness={0.82}
              layers={2}
              mouseInteraction={false}
              intro={false}
              opacity={0.38}
            />
          </div>
          <div className="launch-container launch-hero-grid wrap">
            <div className="launch-hero-copy hero-text">
              <h1 id="launch-heading" data-launch-enter>GitHub<br />Wrap <ShinyText text="2026" color="var(--color-wrapped-lime)" shineColor="var(--color-ink)" speed={1.4} trigger="view" /></h1>
              <p className="launch-intro hero__lead" data-launch-enter>Your contributions, streaks, languages, and stars in nine slides.</p>
              <form data-launch-enter onSubmit={(event) => {
                event.preventDefault();
                const username = input.trim();
                if (!username) return;
                lookup.submit(username);
              }} noValidate>
                <div className="launch-entry">
                  <label htmlFor="username">GitHub username</label>
                  <input ref={field} id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="octocat" value={input}
                    onChange={(event) => setInput(event.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
                </div>
                <button ref={showWrap} type="submit" disabled={!input.trim()}><span>Show Wrap</span><ArrowRight size={17} aria-hidden="true" /></button>
                {fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
                <p id="scope-note" className="note">{DEMO ? "Demo mode · Try meera-builds." : "Look up public GitHub activity."}</p>
              </form>
              {error && !fieldError && (
                <div role="alert" className="error">
                  <p>{errorMessage}</p>
                  {error.retryAt && <p>You can try again after {retryTime(error.retryAt)}.</p>}
                  <button type="button" className="link" onClick={() => lookup.submit(state.username, error.field === "year" ? undefined : state.year)}>
                    {error.field === "year" ? "Use the latest edition" : "Try again"}
                  </button>
                </div>
              )}
              <div className="launch-party-row" data-launch-enter>
                <a className="band-cta" href="/party">Start a Wrapped Party</a>
              </div>
            </div>

            <div className="launch-stage hero__media" data-launch-enter data-hero-stage>
              <BorderGlow className="launch-preview app-frame" backgroundColor="#181b15" borderRadius={24}
                glowColor="83 90 72" glowIntensity={0.55} colors={["#d9f875", "#a1a2f7", "#ff785c"]} fillOpacity={0.18}>
                <div className="launch-preview-head">
                  <span>Sample Wrap</span>
                  <DecryptedText text="2026 edition" animateOn="view" effect="scramble" speed={36} maxIterations={7} />
                </div>
                <WrappedCardPack cards={SAMPLE_CARDS} />
              </BorderGlow>
            </div>
          </div>
        </section>

        <section className="launch-band" id="inside-wrap" aria-labelledby="inside-heading">
          <div className="launch-container wrap">
            <div className="section-head">
              <h2 id="inside-heading">Inside your 2026 Wrap.</h2>
              <p className="launch-lead">These example values show what your own activity summary will look like.</p>
            </div>
            <ul className="launch-metrics" aria-label="Example story stats">
              {EXAMPLE_STATS.map(({ label, icon: Icon, tone, detail, sample, unit }, idx) => (
                <li key={label} data-tone={tone}>
                  <AnimatedContent distance={28} duration={0.65} delay={idx * 0.08} threshold={0.15}>
                    <SpotlightCard className="launch-metric-panel" spotlightColor="var(--metric-accent)"
                      intensity={0.16} borderGlow={0.25} flare={false}>
                      <div className="launch-metric-inner">
                        <Icon size={22} aria-hidden="true" />
                        <p className="launch-metric-number"><span className="sr-only">Example: </span><strong>{sample}</strong><span>{unit}</span></p>
                        <h3>{label}</h3>
                        <p>{detail}</p>
                      </div>
                    </SpotlightCard>
                  </AnimatedContent>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="launch-section" id="story-chapters" aria-labelledby="chapters-heading">
          <div className="launch-container wrap">
            <div className="section-head">
              <h2 id="chapters-heading">The story chapters</h2>
              <p className="launch-lead">Follow the story from your profile to a recap you can keep.</p>
            </div>
            <div className="section-split chapter-split">
              <ol className="chapter-list">
                {CHAPTER_LIST.map(({ name, icon: Icon, detail }) => (
                  <li key={name} className="chapter-row" data-chapter-row>
                    <span className="chapter-symbol"><Icon size={20} aria-hidden="true" /></span>
                    <div>
                      <h3>{name}</h3>
                      <p>{detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="chapter-art chapter-stage-sticky" data-visual>
                <div className="chapter-threads" aria-hidden="true">
                  <Threads color={[0.85, 0.97, 0.46]} accentColor={[0.63, 0.64, 0.97]} amplitude={1.2} distance={0.35}
                    lineCount={48} speed={0.45} opacity={0.42} />
                </div>
                <div className="chapter-deck-wrap">
                  <CardSwap items={CHAPTER_DECK} packTitle="Story Chapters" itemLabel="CHAPTER" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="launch-section launch-section-wide" id="how-it-works" aria-labelledby="works-heading">
          <div className="launch-container wrap">
            <div className="section-head" id="works-heading">
              <ScrollFloat effect="scatter" distance={26} stretch={1.2} scrollStart="top 95%" scrollEnd="top 70%">The data behind your Wrap</ScrollFloat>
              <p className="launch-lead">The recap combines public GitHub stats. Your device generates the PNG.</p>
            </div>
            <div className="section-split">
              <ul className="works-list">
                {HOW_IT_WORKS.map((item) => (
                  <li key={item.title} className="works-row">
                    <div className="works-title">
                      {item.icon === "commit" && <GitCommitHorizontal aria-hidden="true" />}
                      {item.icon === "download" && <Download aria-hidden="true" />}
                      <h3>{item.title}</h3>
                    </div>
                    <p>{item.body}</p>
                  </li>
                ))}
              </ul>
              <div className="works-flow" data-visual aria-hidden="true">
                <div className="works-flow-bg">
                  <FloatingLines
                    linesGradient={["#d9f875", "#a1a2f7", "#ff785c"]}
                    enabledWaves={["top", "middle"]}
                    lineCount={8}
                    animationSpeed={0.55}
                    amplitude={0.85}
                    glow={0.7}
                    brightness={0.85}
                    interactive={false}
                    clickSwirl={false}
                    intro={false}
                    opacity={0.42}
                  />
                </div>
                <svg className="works-flow-lines" viewBox="0 0 400 240" preserveAspectRatio="none">
                  <path data-flow-line="in" d="M 102 58 C 102 104, 200 84, 200 120" />
                  <path data-flow-line="in" d="M 298 58 C 298 104, 200 84, 200 120" />
                  <path data-flow-line="out" d="M 200 148 L 200 184" />
                </svg>
                <span className="works-node" data-flow-node="1"><CalendarDays size={20} /> Contribution calendar</span>
                <span className="works-node" data-flow-node="2"><Code2 size={20} /> Public repositories</span>
                <span className="works-node works-node-core" data-flow-node="3"><GitFork size={22} /> GitHub Wrap</span>
                <span className="works-node works-node-out" data-flow-node="4"><Download size={20} /> PNG recap</span>
              </div>
            </div>
            <a className="band-cta launch-return" href="#wrap-lookup" onClick={focusLookup}>Enter username</a>
          </div>
        </section>
      </main>

      <footer className="launch-footer closing">
        <div className="launch-container footer-inner wrap">
          <div className="footer-brand">
            <span className="launch-wordmark">
              <GitFork aria-hidden="true" />
              <span>GitHub Wrap</span>
            </span>
            <span className="footer-tag">#GitHubWrap2026</span>
          </div>
          <nav className="footer-links" aria-label="Page sections">
            <a href="#wrap-lookup" onClick={focusLookup}>Lookup</a>
            <a href="#inside-wrap">Inside Wrap</a>
            <a href="#story-chapters">Chapters</a>
            <a href="#how-it-works">How it works</a>
          </nav>
          <span className="footer-meta">Public GitHub activity story · 2026 edition</span>
        </div>
      </footer>
    </div>
  );
}

function Result({ wrap, onYear }) {
  const result = useRef(null);
  const heading = useRef(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const style = result.current.style;
    if (!viewport) return;

    function syncViewport() {
      // Keep the story dimensions steady during pinch zoom.
      if (viewport.scale !== 1 || viewport.height <= 0) return;
      style.setProperty("--story-viewport-height", `${viewport.height}px`);
      style.setProperty("--story-viewport-top", `${viewport.offsetTop}px`);
    }
    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <main ref={result} aria-labelledby="result-heading" className="result">
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} demo={DEMO} header={
        <header className="result-bar">
          <div>
            <h2 ref={heading} tabIndex={-1} id="result-heading">@{wrap.username} · {wrap.year}</h2>
            {DEMO && <p className="note">Demo mode · Sample activity</p>}
          </div>
          {wrap.releasedYears.length > 1 && (
            <div className="result-actions">
              <label>
                <span className="sr-only">Edition</span>
                <select value={wrap.year} onChange={(event) => onYear(Number(event.target.value))}>
                  {wrap.releasedYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            </div>
          )}
        </header>
      } />
    </main>
  );
}
