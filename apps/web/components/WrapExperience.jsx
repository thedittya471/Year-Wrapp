"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, GitFork, RotateCcw, ScanLine } from "lucide-react";
import { createLookup } from "../lib/wrap-api.js";
import StoryPlayer from "./StoryPlayer.jsx";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const DEMO = process.env.NEXT_PUBLIC_WRAP_DEMO === "1";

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
  const field = useRef(null);
  const restoreFocus = useRef(false);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: (state) => setState(recallEmptyWorkshop(state)) }), []);
  useEffect(() => () => lookup.cancel(), [lookup]);
  useEffect(() => {
    if (field.current && (restoreFocus.current || state.status === "error")) {
      field.current.focus();
      restoreFocus.current = false;
    }
  }, [state.status]);

  function goBack() {
    lookup.cancel();
    restoreFocus.current = true;
    setState({ status: "idle" });
  }

  if (state.status === "loading") {
    return <Loading username={state.username} onCancel={goBack} />;
  }

  if (state.status === "ready") {
    const { wrap } = state;
    return <Result wrap={wrap} onBack={goBack} onYear={(year) => lookup.submit(wrap.username, year)} />;
  }

  const error = state.status === "error" ? state.error : null;
  const fieldError = error?.field === "username" ? error : null;
  const errorMessage = error?.kind === "offline"
    ? "You seem to be offline, or the server is unreachable. Check your connection and try again."
    : error?.message;

  return (
    <section className="launch">
      <header className="masthead"><GitFork aria-hidden="true" /> GitHub Wrap</header>
      <div className="launch-art" aria-hidden="true" />
      <div className="launch-copy">
        <h1>Every year<br />leaves a trail.</h1>
        <p>Follow your public GitHub year through the projects, people, and changes that shaped it.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (input.trim()) lookup.submit(input.trim());
        }} noValidate>
          <label htmlFor="username">GitHub username</label>
          <div className="row">
            <input ref={field} id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="octocat" value={input}
              onChange={(event) => setInput(event.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
            <button type="submit" disabled={!input.trim()}>Start <ArrowUpRight aria-hidden="true" /></button>
          </div>
          {fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
          <p id="scope-note" className="note">{DEMO ? "Demo mode · Try a sample username like meera-builds." : "Uses public GitHub activity."}</p>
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
    </section>
  );
}

function Loading({ username, onCancel }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section className="loading-screen" aria-labelledby="loading-heading">
      <div className="scanner" aria-hidden="true">
        <div className="scanner-sweep" />
        <i /><i /><i />
        <ScanLine />
      </div>
      <div role="status" aria-live="polite">
        <h1 ref={heading} id="loading-heading" tabIndex={-1}>Mapping your year.</h1>
        <p>{DEMO ? "Loading the sample story for" : "Following the public GitHub trail for"} <strong>@{username}</strong>.</p>
      </div>
      <button type="button" className="loading-cancel" onClick={onCancel}>Cancel</button>
    </section>
  );
}

function Result({ wrap, onBack, onYear }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section aria-labelledby="result-heading" className="result">
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} demo={DEMO} header={
        <header className="result-bar">
          <div>
            <h2 ref={heading} tabIndex={-1} id="result-heading">@{wrap.username} · {wrap.year}</h2>
            {DEMO && <p className="note">Demo mode · Sample activity</p>}
            {wrap.coverage.state === "partial" ? (
              <p className="notice" title={wrap.coverage.label}>Limited coverage</p>
            ) : <p className="note">{wrap.coverage.label}</p>}
          </div>
          <div className="result-actions">
            {wrap.releasedYears.length > 1 && (
              <label>
                <span className="sr-only">Edition</span>
                <select value={wrap.year} onChange={(event) => onYear(Number(event.target.value))}>
                  {wrap.releasedYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            )}
            <button className="new-wrap" type="button" onClick={onBack} aria-label="New wrap" title="New wrap"><RotateCcw aria-hidden="true" /><span>New wrap</span></button>
          </div>
        </header>
      } />
    </section>
  );
}
