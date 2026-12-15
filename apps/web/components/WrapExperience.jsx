"use client";

import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { BrandMark, Wordmark } from "./Brand.jsx";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { createLookup } from "../lib/wrap-api.js";
import PendingScreen from "./PendingScreen.jsx";
import GradientText from "./reactbits/GradientText.jsx";
import Grainient from "./reactbits/Grainient.jsx";
import Orb from "./reactbits/Orb.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import SplitFlapText from "./reactbits/SplitFlapText.jsx";

gsap.registerPlugin(useGSAP);

const PartyExperience = lazy(() => import("./PartyExperience.jsx"));
const StoryPlayer = lazy(() => import("./StoryPlayer.jsx"));

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
const DEMO = process.env.NEXT_PUBLIC_WRAP_DEMO === "1";

const HERO_WORDS = ["WRAP 2026", "COMMITS", "STREAKS", "LANGUAGES", "STARS"];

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
  // Mount the WebGL art after the entrance tween, so shader compiles don't stall the headline.
  const [artReady, setArtReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setArtReady(true), 900);
    return () => clearTimeout(id);
  }, []);
  const isLanding = !partyCode && (state.status === "idle" || state.status === "error");
  useGSAP(() => {
    if (!isLanding || state.status !== "idle") return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-launch-enter]", {
        y: 18, opacity: 0, duration: 0.56, stagger: 0.06, ease: "power3.out",
      });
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
      field.current.focus();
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
        <div className="launch-container launch-nav wrap">
          <span className="launch-wordmark nav__logo">
            <Wordmark />
          </span>
          <nav className="launch-nav-links nav__actions" aria-label="Main navigation">
            <a href="/party">
              <span>Wrapped Party</span>
              <ArrowRight size={14} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="launch-hero hero" id="wrap-lookup" aria-labelledby="launch-heading" data-enter>
          <div className="launch-hero-bg" aria-hidden="true">
            {artReady && (
              <Grainient
                colors={["#0d0f0c", "#1a2015", "#161724", "#10120f"]}
                type="radial"
                speed={0.45}
                flow={0.6}
                silk={0.45}
                softness={1}
                grainAmount={0.07}
                interactive={false}
                clickSwirl={false}
                intro={false}
              />
            )}
          </div>
          <div className="launch-container launch-hero-grid wrap">
            <div className="launch-hero-copy hero-text">
              <span className="launch-edition-pill" data-launch-enter>
                <ShinyText text="2026 Edition" color="var(--color-wrapped-lime)" shineColor="var(--color-ink)" speed={1.5} trigger="view" />
              </span>
              <h1 id="launch-heading" data-launch-enter>
                GitHub<br />
                <GradientText colors={["#d9f875", "#ffffff", "#a1a2f7", "#d9f875"]} animationSpeed={6}>
                  Wrap 2026
                </GradientText>
              </h1>
              <p className="launch-intro hero__lead" data-launch-enter>Your contributions, streaks, languages, and stars in twelve slides.</p>
              <form className="launch-command-form" data-launch-enter onSubmit={(event) => {
                event.preventDefault();
                const username = input.trim();
                if (!username) return;
                lookup.submit(username);
              }} noValidate>
                <div className="launch-search-pill">
                  <label htmlFor="username" className="sr-only">GitHub username</label>
                  <span className="launch-at" aria-hidden="true">@</span>
                  <input ref={field} id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="devclub-nstru" value={input}
                    onChange={(event) => setInput(event.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
                  <button ref={showWrap} type="submit" disabled={!input.trim()}><span>Show Wrap</span><ArrowRight size={17} aria-hidden="true" /></button>
                </div>
                {fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
                <div className="launch-form-meta">
                  <p id="scope-note" className="note">{DEMO ? "Demo mode · Try meera-builds." : "Look up public GitHub activity."}</p>
                  <a className="launch-party-link" href="/party">Start a Wrapped Party <ArrowRight size={13} aria-hidden="true" /></a>
                </div>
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
            </div>

            <div className="launch-stage hero__media launch-orb-stage" data-launch-enter data-hero-stage>
              <div className="launch-orb-bg" aria-hidden="true">
                {artReady && (
                  <Orb
                    colors={["#d9f875", "#a1a2f7", "#ff785c"]}
                    backgroundColor="#000000"
                    size={1.08}
                    glow={1.35}
                    bleed={1.2}
                    wobble={0.85}
                    highlight={1.1}
                    speed={0.85}
                    hoverIntensity={1.1}
                    rotateOnHover
                    followCursor
                    clickPulse
                    intro
                  />
                )}
              </div>
              <div className="launch-flap-overlay" aria-hidden="true">
                <SplitFlapText
                  words={HERO_WORDS}
                  charset="alphanumeric"
                  flipsPerChar={5}
                  flipDuration={0.09}
                  stagger={0.045}
                  cycleDelay={2200}
                  align="center"
                  padTo={10}
                  tileColor="#0e1116"
                  textColor="#ffffff"
                  tileRadius={10}
                  gap={6}
                  fontSize={34}
                  tileStyle="board"
                />
              </div>
            </div>
          </div>
        </section>
      </main>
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
          <BrandMark />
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
