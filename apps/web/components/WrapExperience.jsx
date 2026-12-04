"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, GitCommitHorizontal, GitFork } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createLookup } from "../lib/wrap-api.js";
import PartyExperience from "./PartyExperience.jsx";
import StoryPlayer from "./StoryPlayer.jsx";
import ThermalWave from "./ThermalWave.jsx";
import WrappedCardPack from "./WrappedCardPack.jsx";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
const DEMO = process.env.NEXT_PUBLIC_WRAP_DEMO === "1";

const SAMPLE_CARDS = [
  {
    id: "repeat-builder",
    tab: "Card 1: Builder",
    monogram: "M",
    handle: "@meera-builds",
    title: "The Repeat Builder",
    metricLabel: "Top project",
    metricValue: "campus-map",
    secondLabel: "Peak month",
    secondValue: "October",
    badge: "Sample",
    role: "1st top chapter",
    code: "01",
  },
  {
    id: "made-credits",
    tab: "Card 2: Credits",
    monogram: "#42",
    handle: "@meera-builds",
    title: "Made the Credits",
    metricLabel: "Merged pull request",
    metricValue: "docs-project",
    secondLabel: "Landed on",
    secondValue: "Oct 11, 2026",
    badge: "Verified",
    role: "2nd top chapter",
    code: "02",
  },
  {
    id: "toolkit",
    tab: "Card 3: Toolkit",
    monogram: "TS",
    handle: "@one-commit",
    title: "Your Toolkit",
    metricLabel: "Rank 1 language",
    metricValue: "TypeScript",
    secondLabel: "Edition",
    secondValue: "2026 Wrap",
    badge: "Sample",
    role: "3rd top chapter",
    code: "03",
  },
];

const WRAPPED_QUESTIONS = [
  {
    id: "q-streak",
    label: "Longest streak",
    question: "How many days did you keep it going?",
    answer: "See the longest run of consecutive days on your GitHub calendar.",
    tone: "periwinkle",
  },
  {
    id: "q-weekday",
    label: "Busiest weekday",
    question: "Which weekday did you contribute most?",
    answer: "See which day of the week had the most contributions across your year.",
    tone: "lime",
  },
  {
    id: "q-month",
    label: "Busiest month",
    question: "Which month had the most activity?",
    answer: "Compare your monthly totals on the GitHub contribution calendar.",
    tone: "coral",
  },
];

const CHAPTER_LIST = [
  { name: "Your profile", detail: "Open with your GitHub name and avatar." },
  { name: "Your activity", detail: "See your longest streak, total contributions, busiest month, and busiest weekday." },
  { name: "Your repositories", detail: "Find your top five languages by code size and total public repo stars." },
  { name: "Your recap", detail: "Download or share a 1080 × 1920 PNG summary." },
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
    body: "Counts language bytes in your public, non-forked repositories and stars across all public repositories you own.",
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
  const [questionIndex, setQuestionIndex] = useState(0);
  const [partyCode, setPartyCode] = useState(null);
  const field = useRef(null);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("party");
    if (code) setPartyCode(code.toUpperCase());
  }, []);
  const showWrap = useRef(null);
  const restoreFocus = useRef(false);
  const settleTimer = useRef(null);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, recap: true, onState: (next) => {
    clearTimeout(settleTimer.current);
    if (next.status === "ready") {
      const settled = recallEmptyWorkshop(next);
      const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        setState(settled);
        return;
      }
      setState((current) => (current.status === "loading"
        ? { ...current, completing: true }
        : settled));
      settleTimer.current = setTimeout(() => {
        setState(settled);
      }, 420);
      return;
    }
    setState(next);
  } }), []);
  useEffect(() => () => {
    clearTimeout(settleTimer.current);
    lookup.cancel();
  }, [lookup]);
  useEffect(() => {
    if (restoreFocus.current || state.status === "error") {
      (field.current ?? showWrap.current)?.focus();
      restoreFocus.current = false;
    }
  }, [state.status]);

  function goBack() {
    clearTimeout(settleTimer.current);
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
    return <PartyExperience initialCode={partyCode} />;
  }

  if (state.status === "loading") {
    return <Loading username={state.username} completing={Boolean(state.completing)} onCancel={goBack} />;
  }

  if (state.status === "ready") {
    const { wrap } = state;
    return <Result wrap={wrap}
      onYear={(year) => lookup.submit(wrap.username, year)} />;
  }

  const error = state.status === "error" ? state.error : null;
  const fieldError = error?.field === "username" ? error : null;
  const errorMessage = error?.kind === "offline"
    ? "You seem to be offline, or the server is unreachable. Check your connection and try again."
    : error?.message;
  const activeQuestion = WRAPPED_QUESTIONS[questionIndex];

  return (
    <section className="launch" aria-labelledby="launch-heading">
      <ThermalWave className="launch-wave" />
      <div className="launch-grain" aria-hidden="true" />

      <div className="launch-container">
        <header className="launch-nav">
          <span className="launch-wordmark">
            <GitFork aria-hidden="true" />
            <span>GitHub Wrap</span>
          </span>
          <span className="launch-nav-tag">2026 Edition</span>
        </header>

        <section className="launch-hero" id="wrap-lookup">
          <div className="launch-hero-copy">
            <h1 id="launch-heading">2026 GitHub Wrap.</h1>
            <p className="launch-intro">Your contributions, streaks, languages, and stars in nine slides.</p>
            <form onSubmit={(event) => {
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
              <button ref={showWrap} type="submit" disabled={!input.trim()}>Show Wrap</button>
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
            <div className="launch-party-row">
              <a className="band-cta" href="/party">Start a Wrapped Party</a>
              <span className="note">Compare stats, vote live, and award trophies with friends.</span>
            </div>
          </div>

          <div className="launch-stage">
            <WrappedCardPack cards={SAMPLE_CARDS} />
          </div>
        </section>
      </div>

      <section className="launch-band" id="inside-wrap" aria-labelledby="inside-heading">
        <div className="launch-container carousel-shell">
          <div className="carousel-head">
            <h2 id="inside-heading">Inside your 2026 Wrap.</h2>
            <div className="carousel-tabs" role="tablist" aria-label="Wrap questions">
              {WRAPPED_QUESTIONS.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  className="carousel-tab"
                  aria-selected={questionIndex === index}
                  onClick={() => setQuestionIndex(index)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="carousel-controls">
            <p className="carousel-question" data-tone={activeQuestion.tone}>{activeQuestion.question}</p>
            <p className="launch-lead">{activeQuestion.answer}</p>
            <div className="carousel-pager">
              <button
                type="button"
                className="carousel-step"
                onClick={() => setQuestionIndex((index) => (index + WRAPPED_QUESTIONS.length - 1) % WRAPPED_QUESTIONS.length)}
              >
                Previous
              </button>
              <button
                type="button"
                className="carousel-step"
                onClick={() => setQuestionIndex((index) => (index + 1) % WRAPPED_QUESTIONS.length)}
              >
                Next
              </button>
              <span className="carousel-count">{questionIndex + 1} / {WRAPPED_QUESTIONS.length}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="launch-section" id="story-chapters" aria-labelledby="chapters-heading">
        <div className="launch-container section-split">
          <div className="section-head">
            <h2 id="chapters-heading">Your year in nine slides.</h2>
          </div>
          <ol className="chapter-list">
            {CHAPTER_LIST.map((chapter) => (
              <li key={chapter.name} className="chapter-row">
                <div>
                  <h3>{chapter.name}</h3>
                  <p>{chapter.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="launch-section launch-section-wide" id="how-it-works" aria-labelledby="works-heading">
        <div className="launch-container">
          <div className="section-head">
            <h2 id="works-heading">Where the numbers come from.</h2>
            <p className="launch-lead">One lookup loads your contributions and public repository stats. The download is generated on your device.</p>
          </div>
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
        </div>
      </section>

      <section className="launch-close" aria-labelledby="close-heading">
        <div className="launch-container close-row">
          <div>
            <h2 id="close-heading">Your year in code is ready.</h2>
            <p className="launch-lead">Enter a GitHub username at the top to open your 2026 edition.</p>
          </div>
          <a className="band-cta" href="#wrap-lookup" onClick={focusLookup}>Enter username</a>
        </div>
      </section>

      <footer className="launch-footer">
        <div className="launch-container footer-inner">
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
    </section>
  );
}

const LOADING_MILESTONES = [5, 13, 24, 37, 52, 68, 81, 93];
const MILESTONE_EASE = [0.22, 1, 0.36, 1];

function Loading({ username, completing = false, onCancel }) {
  const heading = useRef(null);
  const reduced = useReducedMotion();
  const [percent, setPercent] = useState(LOADING_MILESTONES[0]);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    if (completing) {
      setPercent(100);
      return undefined;
    }
    if (reduced) {
      setPercent(37);
      return undefined;
    }

    const start = performance.now();
    const stepMs = 680;
    let rafId = 0;

    const tick = (now) => {
      const index = Math.min(LOADING_MILESTONES.length - 1, Math.floor((now - start) / stepMs));
      const next = LOADING_MILESTONES[index];
      setPercent((current) => (next > current ? next : current));
      if (index < LOADING_MILESTONES.length - 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [completing, reduced]);

  return (
    <section className="loading-screen" aria-labelledby="loading-heading">
      <div className="launch-grain" aria-hidden="true" />
      <div className="scanner-sweep" aria-hidden="true" />
      <h1 ref={heading} id="loading-heading" tabIndex={-1} className="loading-sr-heading">
        Mapping your year.
      </h1>
      <div className="loading-stage" role="status" aria-live="polite" aria-label={`Loading ${username.replace(/^@/, "")}, ${percent}%`}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={percent}
            className="loading-percent"
            initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(5px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reduced ? undefined : { opacity: 0, y: -12, filter: "blur(5px)" }}
            transition={{ duration: reduced ? 0 : 0.42, ease: MILESTONE_EASE }}
          >
            {percent}%
          </motion.p>
        </AnimatePresence>
      </div>
      <button type="button" className="loading-cancel" onClick={onCancel}>Cancel</button>
    </section>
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
    <section ref={result} aria-labelledby="result-heading" className="result">
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} demo={DEMO} header={
        <header className="result-bar">
          <div>
            <h2 ref={heading} tabIndex={-1} id="result-heading">@{wrap.username} · {wrap.year}</h2>
            {DEMO && <p className="note">Demo mode · Sample activity</p>}
            {wrap.coverage.state !== "partial" && <p className="note">{wrap.coverage.label}</p>}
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
    </section>
  );
}
