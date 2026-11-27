"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createLookup } from "../lib/wrap-api.js";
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
  const lookupRef = useRef(null);

  const lookup = useMemo(() => createLookup({ baseUrl: BASE_URL, onState: setState }), []);
  lookupRef.current = lookup;
  useEffect(() => () => lookupRef.current.cancel(), []);

  const submit = (e) => {
    e.preventDefault();
    if (input.trim()) lookup.submit(input.trim()); // year omitted: the API picks the latest released edition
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

      {loading && <p role="status" className="note">Looking up public activity for {state.username}… this can take a few seconds.</p>}

      {yearError && (
        <p role="alert" className="error">
          {yearError.message}{" "}
          {state.username && <button type="button" className="link" onClick={() => lookup.submit(state.username)}>Use the latest edition</button>}
        </p>
      )}

      {generalError && (
        <div role="alert" className="error">
          <p>{describe(generalError)}</p>
          {generalError.retryAt && <p>You can try again after {retryTime(generalError.retryAt)}.</p>}
          <button type="button" onClick={() => lookup.submit(state.username, state.year)}>Try again</button>
        </div>
      )}

      {wrap && <Result wrap={wrap} onYear={(y) => lookup.submit(wrap.username, y)} />}
    </div>
  );
}

function Result({ wrap, onYear }) {
  return (
    <section aria-labelledby="result-heading" className="result">
      <h2 id="result-heading">@{wrap.username} · {wrap.year}</h2>
      <p className="note">{wrap.coverage.label}</p>
      {wrap.releasedYears.length > 1 && (
        <label>
          Edition{" "}
          <select value={wrap.year} onChange={(e) => onYear(Number(e.target.value))}>
            {wrap.releasedYears.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      )}
      {wrap.coverage.state === "partial" && <p className="notice">Limited coverage: some public activity couldn’t be fully checked, so this recap shows only what was verified.</p>}
      <StoryPlayer key={`${wrap.username}-${wrap.year}`} wrap={wrap} ending={<ShareCard wrap={wrap} />} />
    </section>
  );
}
