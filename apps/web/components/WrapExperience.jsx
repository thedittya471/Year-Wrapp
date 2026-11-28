"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createLookup } from "../lib/wrap-api.js";
import StoryPlayer from "./StoryPlayer.jsx";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

const retryTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function WrapExperience() {
  const [input, setInput] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const field = useRef(null);
  const restoreFocus = useRef(false);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: setState }), []);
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
      <header className="masthead"><span aria-hidden="true">✳</span> GitHub Wrap</header>
      <div className="launch-art" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((ring) => <i key={ring} style={{ "--ring": ring }} />)}
      </div>
      <div className="launch-copy">
        <h1>Every year<br />leaves a trail.</h1>
        <p>Follow your public GitHub year through the projects, people, and changes that shaped it.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (input.trim()) lookup.submit(input.trim());
        }} noValidate>
          <label htmlFor="username">GitHub username</label>
          <div className="row">
            <input ref={field} id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" value={input}
              onChange={(event) => setInput(event.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
            <button type="submit" disabled={!input.trim()}>Start <span aria-hidden="true">↗</span></button>
          </div>
          {fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
          <p id="scope-note" className="note">Uses public GitHub activity.</p>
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
        <span>✳</span>
      </div>
      <div role="status" aria-live="polite">
        <h1 ref={heading} id="loading-heading" tabIndex={-1}>Mapping your year.</h1>
        <p>Following the public GitHub trail for <strong>@{username}</strong>.</p>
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
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} header={
        <header className="result-bar">
          <div>
            <h2 ref={heading} tabIndex={-1} id="result-heading">@{wrap.username} · {wrap.year}</h2>
            {wrap.coverage.state === "partial" ? (
              <p className="notice" title={wrap.coverage.label}>Limited coverage</p>
            ) : <p className="note">{wrap.coverage.label}</p>}
          </div>
          <div className="result-actions">
            {wrap.releasedYears.length > 1 && (
              <label>
                Edition{" "}
                <select value={wrap.year} onChange={(event) => onYear(Number(event.target.value))}>
                  {wrap.releasedYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            )}
            <button type="button" onClick={onBack}>New wrap</button>
          </div>
        </header>
      } />
    </section>
  );
}
