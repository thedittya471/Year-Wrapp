import { validateError, validateParty } from "@wrap/contracts";

const fail = (kind, message) => ({ ok: false, error: { kind, message } });
const OFFLINE = "Can't reach the server. Check your connection and try again.";
const MALFORMED = "The server sent something we couldn't read. Please try again.";

const isAbort = (e) => e?.name === "AbortError";

async function requestJson(url, options = {}, fetch = globalThis.fetch) {
  let res;
  let body;
  try {
    res = await fetch(url, options);
    body = await res.json().catch((e) => { if (isAbort(e)) throw e; return undefined; });
  } catch (e) {
    return isAbort(e) ? { ok: false, aborted: true } : fail("offline", OFFLINE);
  }
  if (body === undefined) return fail("malformed", MALFORMED);
  if (!res.ok) {
    return validateError(body).ok
      ? { ok: false, error: { kind: "api", status: res.status, ...body.error } }
      : fail("malformed", MALFORMED);
  }
  if (!body.party || !validateParty(body.party).ok) return fail("malformed", MALFORMED);
  return { ok: true, data: body };
}

const api = (baseUrl, path) => `${baseUrl.replace(/\/+$/, "")}${path}`;
const post = (url, payload, { signal, fetch } = {}) => requestJson(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
  signal,
}, fetch);

// Same time zone as the solo lookup, so both read the same stored wrap.
const localTimeZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

export const createParty = ({ baseUrl = "", username, partyName, year, tz = localTimeZone(), signal, fetch }) =>
  post(api(baseUrl, "/api/parties"), { username, partyName, year, tz }, { signal, fetch });

export const getParty = ({ baseUrl = "", code, signal, fetch }) =>
  requestJson(api(baseUrl, `/api/parties/${encodeURIComponent(code)}`), { signal }, fetch);

export const joinParty = ({ baseUrl = "", code, username, tz = localTimeZone(), signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/join`), { username, tz }, { signal, fetch });

export const startParty = ({ baseUrl = "", code, hostToken, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/start`), { hostToken }, { signal, fetch });

export const setPartySlide = ({ baseUrl = "", code, hostToken, slideIndex, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/slide`), { hostToken, slideIndex }, { signal, fetch });

export const voteParty = ({ baseUrl = "", code, memberToken, slideId, targetUsername, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/vote`), { memberToken, slideId, targetUsername }, { signal, fetch });

export const revealPartyPoll = ({ baseUrl = "", code, hostToken, slideId, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/reveal`), { hostToken, slideId }, { signal, fetch });

export const restartParty = ({ baseUrl = "", code, hostToken, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/restart`), { hostToken }, { signal, fetch });

export const togglePartyPause = ({ baseUrl = "", code, hostToken, signal, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/pause`), { hostToken }, { signal, fetch });

export function subscribeParty({ baseUrl = "", code, onParty, onError }) {
  if (typeof EventSource === "undefined") return () => {};
  const source = new EventSource(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/events`));
  source.addEventListener("party", (event) => {
    try {
      const party = JSON.parse(event.data);
      if (validateParty(party).ok) onParty(party);
    } catch {
      /* ignore malformed frame */
    }
  });
  source.onerror = () => onError?.();
  return () => source.close();
}

const sessionKey = (code) => `wrap-party:${String(code).toUpperCase()}`;

export function loadPartySession(code) {
  try {
    const raw = sessionStorage.getItem(sessionKey(code));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function savePartySession(code, session) {
  try {
    sessionStorage.setItem(sessionKey(code), JSON.stringify(session));
  } catch {
    /* ignore storage errors */
  }
}
