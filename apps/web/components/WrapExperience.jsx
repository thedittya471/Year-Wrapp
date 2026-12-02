"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, Download, GitCommitHorizontal, GitFork, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createLookup } from "../lib/wrap-api.js";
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
    id: "q-project",
    label: "Top project",
    question: "Which repository held your focus?",
    answer: "Your top projects, active days, and first observed commit in one place.",
    tone: "periwinkle",
  },
  {
    id: "q-pr",
    label: "Outside PR",
    question: "Which pull request landed outside your repo?",
    answer: "Every merged contribution and collaborator crossing links straight to its GitHub receipt.",
    tone: "lime",
  },
  {
    id: "q-month",
    label: "Peak month",
    question: "Which month changed the plot?",
    answer: "Follow your busiest stretch, language toolkit, and the steady streak behind it.",
    tone: "coral",
  },
];

const CHAPTER_LIST = [
  { name: "Departure", detail: "Opens on your first observed commit or repository launch of the year." },
  { name: "Project map", detail: "Ranks the public repositories you returned to most across active days." },
  { name: "Your toolkit", detail: "Highlights the languages and merged pull requests behind your streak." },
  { name: "Your recap", detail: "Packages your archetype card into an instant 1080 × 1920 PNG poster." },
];

const HOW_IT_WORKS = [
  {
    icon: "commit",
    title: "Public activity, verified",
    body: "Reads public commits, new repositories, and merged pull requests with direct GitHub receipt links.",
  },
  {
    icon: "download",
    title: "One fetch, local export",
    body: "Switching editions, replaying scenes, and exporting your PNG card never trigger extra API calls.",
  },
  {
    icon: "shield",
    title: "Optional private scope",
    body: "Connect GitHub when you want authorized private repositories included alongside public work.",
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
  const [connection, setConnection] = useState(null);
  const [connectionNotice, setConnectionNotice] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [mode, setMode] = useState(null);
  const [input, setInput] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [questionIndex, setQuestionIndex] = useState(0);
  const field = useRef(null);
  const showWrap = useRef(null);
  const restoreFocus = useRef(false);
  const settleTimer = useRef(null);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: (next) => {
    clearTimeout(settleTimer.current);
    if (next.connected && next.error?.code === "GITHUB_CONNECT_REQUIRED") {
      setConnection((current) => current && { ...current, username: null });
    }
    if (next.status === "ready") {
      const settled = next.connected ? next : recallEmptyWorkshop(next);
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
  useEffect(() => {
    if (DEMO) return;
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("github");
    const controller = new AbortController();
    fetch(`${BASE_URL}/api/github/session`, { credentials: "include", signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      const session = await response.json();
      if (controller.signal.aborted) return;
      setConnection(session);
      if (!outcome) return;
      url.searchParams.delete("github");
      window.history.replaceState(window.history.state, "", url);
      setMode("github");
      if (outcome !== "connected" || !session.username) {
        setConnectionNotice(outcome === "permissions"
          ? "Authorize repository and organization access on GitHub to include private activity."
          : "GitHub couldn’t complete the connection. Please try again.");
      }
    }).catch(() => {
      if (outcome && !controller.signal.aborted) setConnectionNotice("We couldn’t reach the server to finish connecting GitHub.");
    });
    return () => controller.abort();
  }, []);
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

  async function signOut() {
    setSigningOut(true);
    const response = await fetch(`${BASE_URL}/api/github/disconnect`, { method: "POST", credentials: "include" }).catch(() => null);
    setSigningOut(false);
    if (response?.ok) {
      goBack();
      setMode((current) => current ?? "github");
      setConnection((current) => current && { ...current, username: null });
      setConnectionNotice("");
    } else setConnectionNotice("Couldn’t sign out of GitHub. Please try again.");
  }

  function focusLookup(event) {
    if (!useGitHub && field.current) {
      event.preventDefault();
      field.current.focus();
    }
  }

  if (state.status === "loading") {
    return <Loading username={state.username} connected={state.connected} completing={Boolean(state.completing)} onCancel={goBack} />;
  }

  if (state.status === "ready") {
    const { wrap } = state;
    return <Result wrap={wrap} shareWrap={state.shareWrap} connected={state.connected}
      onYear={(year) => lookup.submit(wrap.username, year, state.connected)} />;
  }

  const error = state.status === "error" ? state.error : null;
  const useGitHub = mode === "github" || (mode === null && Boolean(connection?.username));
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
            <p className="launch-intro">Your commits, pull requests, and top projects turned into one shareable story.</p>
            <form onSubmit={(event) => {
              event.preventDefault();
              if (signingOut) return;
              if (useGitHub) {
                if (connection?.username) lookup.submit(connection.username, undefined, true);
                return;
              }
              const username = input.trim();
              if (!username) return;
              const connected = connection?.username?.toLowerCase() === username.replace(/^@/, "").toLowerCase();
              lookup.submit(username, undefined, connected);
            }} noValidate>
              {connection && <fieldset className="launch-modes">
                <legend>Choose how to start</legend>
                <label><input type="radio" name="wrap-mode" checked={!useGitHub} onChange={() => setMode("username")} /><span>Use a username</span></label>
                <label><input type="radio" name="wrap-mode" checked={useGitHub} onChange={() => setMode("github")} /><span>Connect GitHub</span></label>
              </fieldset>}
              <div className="launch-entry">
                {useGitHub ? (
                  connection?.username ? <p className="launch-account"><CircleCheck aria-hidden="true" /><strong>@{connection.username}</strong></p>
                    : <a className="launch-connect" href={`${BASE_URL}/api/github/connect`}>Authorize on GitHub</a>
                ) : <>
                  <label htmlFor="username">GitHub username</label>
                  <input ref={field} id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="octocat" value={input}
                    onChange={(event) => setInput(event.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
                </>}
              </div>
              <button ref={showWrap} type="submit" disabled={signingOut || (useGitHub ? !connection?.username : !input.trim())}>Show Wrap</button>
              {!useGitHub && fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
              <p id="scope-note" className="note">{useGitHub ? "Includes public and authorized private activity." : DEMO ? "Demo mode · Try meera-builds." : "Look up public GitHub activity."}</p>
            </form>
            {useGitHub && connection?.username && <button type="button" className="link launch-sign-out" disabled={signingOut} onClick={signOut}>
              {signingOut ? "Signing out…" : "Sign out"}
            </button>}
            {connectionNotice && <p className="error" role="alert">{connectionNotice}</p>}
            {error && !fieldError && (
              <div role="alert" className="error">
                <p>{errorMessage}</p>
                {error.retryAt && <p>You can try again after {retryTime(error.retryAt)}.</p>}
                {error.code !== "GITHUB_CONNECT_REQUIRED" &&
                  <button type="button" className="link" onClick={() => lookup.submit(state.username, error.field === "year" ? undefined : state.year, state.connected)}>
                    {error.field === "year" ? "Use the latest edition" : "Try again"}
                  </button>}
              </div>
            )}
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
            <h2 id="chapters-heading">Four chapters, built from receipts.</h2>
            <p className="launch-lead">Every scene opens on real public activity and ends with a 1080 × 1920 PNG poster.</p>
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
            <h2 id="works-heading">GitHub activity, turned into receipts.</h2>
            <p className="launch-lead">One lookup loads your commits and pull requests once, then every replay and export runs locally.</p>
          </div>
          <ul className="works-list">
            {HOW_IT_WORKS.map((item) => (
              <li key={item.title} className="works-row">
                <div className="works-title">
                  {item.icon === "commit" && <GitCommitHorizontal aria-hidden="true" />}
                  {item.icon === "download" && <Download aria-hidden="true" />}
                  {item.icon === "shield" && <ShieldCheck aria-hidden="true" />}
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

function Loading({ username, connected, completing = false, onCancel }) {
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
    const stepMs = connected ? 1250 : 680;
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
  }, [connected, completing, reduced]);

  return (
    <section className="loading-screen" aria-labelledby="loading-heading">
      <div className="launch-grain" aria-hidden="true" />
      <div className="scanner-sweep" aria-hidden="true" />
      <h1 ref={heading} id="loading-heading" tabIndex={-1} className="loading-sr-heading">
        {connected ? "Collecting your GitHub activity." : "Mapping your year."}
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

function Result({ wrap, shareWrap, connected, onYear }) {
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
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} shareWrap={shareWrap} connected={connected} demo={DEMO} header={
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
