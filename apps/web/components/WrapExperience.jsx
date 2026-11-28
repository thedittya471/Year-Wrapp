"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createLookup, fetchWrap } from "../lib/wrap-api.js";
import ShareCard from "./ShareCard.jsx";
import StoryPlayer from "./StoryPlayer.jsx";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

// Messages for failures that have no server message of their own.
function describe(error) {
  if (error.kind === "offline") return "You seem to be offline, or the server is unreachable. Check your connection and try again.";
  if (error.kind === "malformed") return error.message;
  return error.message;
}

const retryTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function WrapExperience() {
  const [input, setInput] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [account, setAccount] = useState(null);
  const [timeZone, setTimeZone] = useState("");
  const [connectError, setConnectError] = useState("");
  const lookupRef = useRef(null);

  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: setState }), []);
  lookupRef.current = lookup;
  useEffect(() => () => lookupRef.current.cancel(), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${BASE_URL}/api/github/session`, { credentials: "include", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((next) => { if (!controller.signal.aborted && next?.enabled) setAccount(next); }).catch(() => {});
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setTimeZone(tz);
    const url = new URL(window.location.href);
    const status = url.searchParams.get("github");
    if (status) {
      url.searchParams.delete("github");
      window.history.replaceState(null, "", url);
      if (status !== "connected") setConnectError("GitHub connection did not finish. Try connecting again.");
    }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!account?.expiresAt) return;
    const timer = window.setTimeout(() => {
      if (state.connected) { lookup.cancel(); setState({ status: "idle" }); }
      setAccount({ enabled: true, username: null });
    }, Math.max(0, account.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [account, state.connected, lookup]);

  useEffect(() => {
    if (!state.connected) return;
    const hide = () => {
      if (document.visibilityState !== "hidden") return;
      lookup.cancel();
      setState({ status: "idle" });
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [state.connected, lookup]);

  const load = (username, year, connected = false) => {
    lookup.submit(username, year, { connected, timeZone: connected ? timeZone || undefined : undefined });
  };

  const disconnect = async () => {
    if (state.connected) { lookup.cancel(); setState({ status: "idle" }); }
    setConnectError("");
    try {
      const response = await fetch(`${BASE_URL}/api/github/disconnect`, { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error();
      setAccount({ enabled: true, username: null });
    } catch {
      setConnectError("Could not disconnect GitHub. Try again.");
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (input.trim()) load(input.trim()); // year omitted: the API picks the latest released edition
  };

  const error = state.status === "error" ? state.error : null;
  const fieldError = error?.field === "username" ? error : null;
  const yearError = error?.field === "year" ? error : null;
  const generalError = error && !fieldError && !yearError ? error : null;
  const wrap = state.status === "ready" ? state.wrap : null;
  const loading = state.status === "loading";

  return (
    <div className="experience">
      <form onSubmit={submit} noValidate>
        <label htmlFor="username">GitHub username</label>
        <div className="row">
          <input id="username" name="username" autoComplete="off" autoCapitalize="none" spellCheck="false" value={input}
            onChange={(e) => setInput(e.target.value)} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "username-error" : "scope-note"} />
          <button type="submit" disabled={loading || !input.trim()}>{loading ? "Looking…" : "Start"}</button>
        </div>
        {fieldError && <p id="username-error" role="alert" className="error">{fieldError.message}</p>}
        <p id="scope-note" className="note">Only public activity is used. A recap of the current year covers activity through the last completed day (UTC).</p>
      </form>

      {account?.enabled && (
        <section className="connection" aria-label="GitHub connection">
          {account.username && error?.code !== "GITHUB_CONNECT_REQUIRED" ? <>
            <p>Connected as @{account.username}. Your connected recap is visible in this session.</p>
            <label htmlFor="wrap-time-zone">Time zone for late-night activity</label>
            <input id="wrap-time-zone" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} />
            <p className="note">Check the time zone before starting your connected recap.</p>
            <button type="button" disabled={loading} onClick={() => load(account.username, undefined, true)}>Start connected recap</button>{" "}
            {account.installUrl && <a href={account.installUrl}>Select repositories on GitHub</a>}{" "}
            <button type="button" className="link" onClick={disconnect}>Disconnect</button>
          </> : <>
            <a href={`${BASE_URL}/api/github/start`}>Connect GitHub</a>
            <p className="note">Install the read-only app on repositories you approve to include private activity. Organization repositories may require approval.</p>
          </>}
        </section>
      )}
      {connectError && <p role="alert" className="error">{connectError}</p>}
      {loading && <p role="status" className="note">Looking up {state.connected ? "authorized" : "public"} activity for {state.username}… this can take a few seconds.</p>}

      {yearError && (
        <p role="alert" className="error">
          {yearError.message}{" "}
          {state.username && <button type="button" className="link" onClick={() => load(state.username, undefined, state.connected)}>Use the latest edition</button>}
        </p>
      )}

      {generalError && (
        <div role="alert" className="error">
          <p>{describe(generalError)}</p>
          {generalError.retryAt && <p>You can try again after {retryTime(generalError.retryAt)}.</p>}
          <button type="button" onClick={() => load(state.username, state.year, state.connected)}>Try again</button>
        </div>
      )}

      {wrap && <Result wrap={wrap} onYear={(year) => load(wrap.username, year, state.connected)}
        ending={state.connected ? <PublicEnding username={wrap.username} year={wrap.year} /> : <ShareCard wrap={wrap} />} />}
    </div>
  );
}

function PublicEnding({ username, year }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  if (result?.ok) return <ShareCard wrap={result.wrap} />;
  return (
    <div>
      <button type="button" disabled={loading} onClick={async () => {
        const request = new AbortController();
        controller.current = request;
        setLoading(true);
        const next = await fetchWrap({ baseUrl: BASE_URL, username, year, signal: request.signal });
        if (request.signal.aborted) return;
        setLoading(false);
        setResult(next);
      }}>{loading ? "Loading public card…" : "Load public share card"}</button>
      {result?.error && <p role="alert">{describe(result.error)}</p>}
    </div>
  );
}

function Result({ wrap, onYear, ending }) {
  return (
    <section aria-labelledby="result-heading" className="result">
      <h2 id="result-heading">@{wrap.username} · {wrap.year}</h2>
      <p className="note">{wrap.coverage.label}</p>
      {wrap.scope === "connected" && <p className="note">{wrap.authorizedRepoCount > 0
        ? `${wrap.authorizedRepoCount} private or internal repositories authorized.`
        : "No private repositories are authorized yet. Select repositories on GitHub or check organization approval."}</p>}
      {wrap.releasedYears.length > 1 && (
        <label>
          Edition{" "}
          <select value={wrap.year} onChange={(e) => onYear(Number(e.target.value))}>
            {wrap.releasedYears.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      )}
      {wrap.coverage.state === "partial" && <p className="notice">Limited coverage. This recap shows verified activity from the sources we could check.</p>}
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} ending={ending} />
    </section>
  );
}
