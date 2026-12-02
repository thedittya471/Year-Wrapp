import { validateError, validateWrap } from "@wrap/contracts";

const fail = (kind, message) => ({ ok: false, error: { kind, message } });
const OFFLINE = "Can't reach the server. Check your connection and try again.";
const MALFORMED = "The server sent something we couldn't read. Please try again.";
const isAbort = (e) => e?.name === "AbortError";

/**
 * One wrap request. Returns { ok: true, wrap } | { ok: false, error } | { aborted: true }.
 * error.kind: "offline" | "malformed" | "api" (api errors carry code, message, field?, retryAt?, status).
 * Success and failure payloads are validated separately, so one can never pass as the other.
 */
export async function fetchWrap({ baseUrl = "", username, year, connected = false, signal, fetch = globalThis.fetch }) {
  const params = new URLSearchParams(connected ? {} : { username });
  if (year != null) params.set("year", String(year));
  const apiBase = baseUrl.replace(/\/+$/, "");
  let res;
  let body;
  try {
    const path = connected ? "/api/me/wrap" : "/api/wrap";
    res = await fetch(`${apiBase}${path}?${params}`, connected ? { signal, credentials: "include" } : { signal });
    body = await res.json().catch((e) => { if (isAbort(e)) throw e; return undefined; });
  } catch (e) {
    return isAbort(e) ? { aborted: true } : fail("offline", OFFLINE);
  }
  if (body === undefined) return fail("malformed", MALFORMED);
  if (res.status === 200) {
    if (!connected) return validateWrap(body).ok ? { ok: true, wrap: body } : fail("malformed", MALFORMED);
    if (validateWrap(body?.wrap).ok && (body.shareWrap === null || validateWrap(body.shareWrap).ok)) {
      return { ok: true, wrap: body.wrap, shareWrap: body.shareWrap };
    }
    return fail("malformed", MALFORMED);
  }
  return validateError(body).ok ? { ok: false, error: { kind: "api", status: res.status, ...body.error } } : fail("malformed", MALFORMED);
}

/**
 * Tracks the latest lookup. A newer submit aborts the previous request and any late response is ignored,
 * so the displayed story always belongs to the last submitted handle.
 * onState receives { status: "loading" | "ready" | "error", username, year, wrap?, error? }.
 */
export function createLookup({ baseUrl, fetch, onState }) {
  let latest = 0;
  let controller = null;
  return {
    async submit(username, year, connected = false) {
      controller?.abort();
      const id = ++latest;
      controller = new AbortController();
      const selection = { username, year, ...(connected && { connected }) };
      onState({ status: "loading", ...selection });
      const out = await fetchWrap({ baseUrl, username, year, connected, signal: controller.signal, fetch });
      if (out.aborted || id !== latest) return;
      onState(out.ok
        ? { status: "ready", ...selection, wrap: out.wrap, ...(connected && { shareWrap: out.shareWrap }) }
        : { status: "error", ...selection, error: out.error });
    },
    cancel() { latest++; controller?.abort(); },
  };
}
