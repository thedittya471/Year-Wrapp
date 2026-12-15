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
export async function fetchWrap({ baseUrl = "", username, year, timeZone, recap = false, signal, fetch = globalThis.fetch, retryMs = 3000 }) {
  const params = new URLSearchParams({ username });
  if (recap) params.set("view", "recap");
  if (year != null) params.set("year", String(year));
  if (timeZone) params.set("tz", timeZone);
  const apiBase = baseUrl.replace(/\/+$/, "");
  let res;
  let body;
  try {
    res = await fetch(`${apiBase}/api/wrap?${params}`, { signal });
    body = await res.json().catch((e) => { if (isAbort(e)) throw e; return undefined; });
  } catch (e) {
    if (isAbort(e)) return { aborted: true };
    if (!retryMs) return fail("offline", OFFLINE);
    // Try once more: a dropped connection or an API restart is usually over in seconds.
    await new Promise((resolve) => setTimeout(resolve, retryMs));
    return signal?.aborted ? { aborted: true }
      : fetchWrap({ baseUrl, username, year, timeZone, recap, signal, fetch, retryMs: 0 });
  }
  if (body === undefined) return fail("malformed", MALFORMED);
  if (res.status === 200) {
    return validateWrap(body).ok ? { ok: true, wrap: body } : fail("malformed", MALFORMED);
  }
  return validateError(body).ok ? { ok: false, error: { kind: "api", status: res.status, ...body.error } } : fail("malformed", MALFORMED);
}

/**
 * Tracks the latest lookup. A newer submit aborts the previous request and any late response is ignored,
 * so the displayed story always belongs to the last submitted handle.
 * onState receives { status: "loading" | "ready" | "error", username, year, wrap?, error? }.
 */
export function createLookup({ baseUrl, recap, fetch, onState }) {
  let latest = 0;
  let controller = null;
  return {
    async submit(username, year) {
      controller?.abort();
      const id = ++latest;
      controller = new AbortController();
      const selection = { username, year };
      onState({ status: "loading", ...selection });
      const timeZone = typeof window === "undefined" ? undefined : new Intl.DateTimeFormat().resolvedOptions().timeZone;
      const out = await fetchWrap({ baseUrl, username, year, timeZone, recap, signal: controller.signal, fetch });
      if (out.aborted || id !== latest) return;
      onState(out.ok
        ? { status: "ready", ...selection, wrap: out.wrap }
        : { status: "error", ...selection, error: out.error });
    },
    cancel() { latest++; controller?.abort(); },
  };
}
