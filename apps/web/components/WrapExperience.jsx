"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, GitFork, RotateCcw, ScanLine } from "lucide-react";
import { createLookup } from "../lib/wrap-api.js";
import StoryPlayer from "./StoryPlayer.jsx";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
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
  const [connection, setConnection] = useState(null);
  const [connectionNotice, setConnectionNotice] = useState("");
  const [input, setInput] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const field = useRef(null);
  const restoreFocus = useRef(false);
  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: (next) => {
    if (next.connected && next.error?.code === "GITHUB_CONNECT_REQUIRED") {
      setConnection((current) => current && { ...current, username: null });
    }
    setState(next.connected ? next : recallEmptyWorkshop(next));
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
      if (outcome === "connected" && session.username) lookup.submit(session.username, undefined, true);
      else setConnectionNotice(outcome === "permissions"
        ? "Authorize repository and organization access on GitHub to include private activity."
        : "GitHub couldn’t complete the connection. Please try again.");
    }).catch(() => {
      if (outcome && !controller.signal.aborted) setConnectionNotice("We couldn’t reach the server to finish connecting GitHub.");
    });
    return () => controller.abort();
  }, [lookup]);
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

  async function signOut() {
    const response = await fetch(`${BASE_URL}/api/github/disconnect`, { method: "POST", credentials: "include" }).catch(() => null);
    goBack();
    if (response?.ok) setConnection((current) => current && { ...current, username: null });
    else setConnectionNotice("Couldn’t sign out of GitHub. Open your wrap and try again.");
  }

  if (state.status === "loading") {
    return <Loading username={state.username} connected={state.connected} onCancel={goBack} />;
  }

  if (state.status === "ready") {
    const { wrap } = state;
    return <Result wrap={wrap} shareWrap={state.shareWrap} connected={state.connected} onBack={goBack} onSignOut={signOut}
      onYear={(year) => lookup.submit(wrap.username, year, state.connected)} />;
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
        <p>Follow your GitHub year through the projects, people, and changes that shaped it.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          const username = input.trim();
          if (!username) return;
          const connected = connection?.username?.toLowerCase() === username.replace(/^@/, "").toLowerCase();
          lookup.submit(username, undefined, connected);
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
        {connection && <div className="launch-connected">
          {connection.username
            ? <button type="button" onClick={() => lookup.submit(connection.username, undefined, true)}>Open your GitHub wrap <ArrowUpRight aria-hidden="true" /></button>
            : <a href={`${BASE_URL}/api/github/connect`}>Connect GitHub for private activity <ArrowUpRight aria-hidden="true" /></a>}
        </div>}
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
    </section>
  );
}

function Loading({ username, connected, onCancel }) {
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
        <h1 ref={heading} id="loading-heading" tabIndex={-1}>{connected ? "Collecting your GitHub activity." : "Mapping your year."}</h1>
        <p>{DEMO ? "Loading the sample story for" : connected ? "Checking the repositories GitHub authorized for" : "Following the public GitHub trail for"} <strong>@{username.replace(/^@/, "")}</strong>.{connected && " Your wrap opens when collection finishes."}</p>
      </div>
      <button type="button" className="loading-cancel" onClick={onCancel}>Cancel</button>
    </section>
  );
}

function Result({ wrap, shareWrap, connected, onBack, onYear, onSignOut }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section aria-labelledby="result-heading" className="result">
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} shareWrap={shareWrap} connected={connected} demo={DEMO} header={
        <header className="result-bar">
          <div>
            <h2 ref={heading} tabIndex={-1} id="result-heading">@{wrap.username} · {wrap.year}</h2>
            {DEMO && <p className="note">Demo mode · Sample activity</p>}
            {wrap.coverage.state === "partial" ? (
              <p className="notice" title={wrap.coverage.label}>{connected ? wrap.coverage.label : "Limited coverage"}</p>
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
            {connected && <button type="button" onClick={onSignOut}>Sign out</button>}
            <button className="new-wrap" type="button" onClick={onBack} aria-label="New wrap" title="New wrap"><RotateCcw aria-hidden="true" /><span>New wrap</span></button>
          </div>
        </header>
      } />
    </section>
  );
}
