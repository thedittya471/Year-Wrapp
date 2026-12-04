import { validateError, validateParty } from "@wrap/contracts";

const fail = (kind, message) => ({ ok: false, error: { kind, message } });
const OFFLINE = "Can't reach the server. Check your connection and try again.";
const MALFORMED = "The server sent something we couldn't read. Please try again.";

async function requestJson(url, options = {}, fetch = globalThis.fetch) {
  let res;
  let body;
  try {
    res = await fetch(url, options);
    body = await res.json().catch(() => undefined);
  } catch {
    return fail("offline", OFFLINE);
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
const post = (url, payload, fetch) => requestJson(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
}, fetch);

export const createParty = ({ baseUrl = "", username, partyName, year, tz, fetch }) =>
  post(api(baseUrl, "/api/parties"), { username, partyName, year, tz }, fetch);

export const getParty = ({ baseUrl = "", code, fetch }) =>
  requestJson(api(baseUrl, `/api/parties/${encodeURIComponent(code)}`), {}, fetch);

export const joinParty = ({ baseUrl = "", code, username, tz, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/join`), { username, tz }, fetch);

export const startParty = ({ baseUrl = "", code, hostToken, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/start`), { hostToken }, fetch);

export const setPartySlide = ({ baseUrl = "", code, hostToken, slideIndex, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/slide`), { hostToken, slideIndex }, fetch);

export const voteParty = ({ baseUrl = "", code, memberToken, slideId, targetUsername, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/vote`), { memberToken, slideId, targetUsername }, fetch);

export const revealPartyPoll = ({ baseUrl = "", code, hostToken, slideId, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/reveal`), { hostToken, slideId }, fetch);

export const restartParty = ({ baseUrl = "", code, hostToken, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/restart`), { hostToken }, fetch);

export const togglePartyPause = ({ baseUrl = "", code, hostToken, fetch }) =>
  post(api(baseUrl, `/api/parties/${encodeURIComponent(code)}/pause`), { hostToken }, fetch);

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
