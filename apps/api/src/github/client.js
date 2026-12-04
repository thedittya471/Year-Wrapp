// Authenticated GitHub transport. Fixed origins, per-lookup budget, classified errors.
// The token is only ever sent to API_ORIGIN and never appears in errors or logs.

export const API_ORIGIN = "https://api.github.com";
const PROFILE_ORIGIN = "https://github.com";

export class GithubError extends Error {
  // kind: auth | rate_limited | unavailable | timeout | bad_response | bad_request | not_found | forbidden | budget
  constructor(kind, { retryAt, reason } = {}) {
    super(`GitHub request failed: ${reason ?? kind}`);
    this.kind = kind;
    this.reason = reason ?? kind;
    if (retryAt) this.retryAt = retryAt;
  }
}

function retryAtFrom(res, now) {
  const after = Number(res.headers.get("retry-after"));
  if (after > 0) return new Date(now + after * 1000).toISOString();
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (reset > 0) return new Date(reset * 1000).toISOString();
}

function classify(res, now) {
  const s = res.status;
  const limited = s === 429 || (s === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")));
  if (limited) return new GithubError("rate_limited", { retryAt: retryAtFrom(res, now) });
  if (s === 401) return new GithubError("auth");
  if (s === 403) return new GithubError("forbidden");
  if (s === 404) return new GithubError("not_found");
  if (s >= 500) return new GithubError("unavailable");
  return new GithubError("bad_request");
}

const nextLink = (res) => /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") ?? "")?.[1];

/** limits: { maxRequests, maxPages, deadlineMs, requestTimeoutMs }. Call lookup() once per user lookup. */
export function createGithubClient({ token, fetch = globalThis.fetch, clock = Date.now, limits }) {
  function lookup({ maxRequests = limits.maxRequests, deadlineMs = limits.deadlineMs } = {}) {
    const started = clock();
    let requests = 0;

    async function send(url, init = {}, publicProfile = false) {
      if (new URL(url).origin !== (publicProfile ? PROFILE_ORIGIN : API_ORIGIN)) throw new GithubError("bad_request");
      const elapsed = clock() - started;
      if (elapsed >= deadlineMs) throw new GithubError("budget", { reason: "deadline" });
      if (requests >= maxRequests) throw new GithubError("budget", { reason: "request_cap" });
      requests++;
      const timeout = Math.min(limits.requestTimeoutMs, deadlineMs - elapsed);
      const timeoutSignal = AbortSignal.timeout(timeout);
      let res;
      try {
        res = await fetch(url, {
          ...init,
          headers: {
            "user-agent": "wrap-api",
            ...(publicProfile ? {} : { accept: "application/vnd.github+json", authorization: `Bearer ${token}` }),
            ...init.headers,
          },
          signal: timeoutSignal,
        });
      } catch (err) {
        const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
        throw new GithubError(timedOut ? "timeout" : "unavailable");
      }
      if (!res.ok) throw Object.assign(classify(res, clock()), { status: res.status });
      let body;
      try {
        body = await (publicProfile ? res.text() : res.json());
      } catch {
        throw new GithubError("bad_response");
      }
      return { body, res };
    }

    /** One REST call. params are URL-encoded. */
    async function rest(path, params = {}) {
      const url = new URL(path, API_ORIGIN);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
      return (await send(url)).body;
    }

    /** Follows Link rel=next. Returns { items, complete, reason? }; a later-page failure keeps earlier items. */
    async function restPaged(path, params = {}, { pick = (b) => b } = {}) {
      let url = new URL(path, API_ORIGIN);
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
      const items = [];
      for (let page = 1; ; page++) {
        let out;
        try {
          out = await send(url);
        } catch (err) {
          if (page === 1 || !(err instanceof GithubError)) throw err;
          return { items, complete: false, reason: err.reason, ...(err.retryAt && { retryAt: err.retryAt }) };
        }
        items.push(...pick(out.body));
        const next = nextLink(out.res);
        if (!next) return { items, complete: true };
        let nextUrl;
        try {
          nextUrl = new URL(next, url);
        } catch {
          return { items, complete: false, reason: "bad_pagination_url" };
        }
        if (nextUrl.origin !== API_ORIGIN) {
          return { items, complete: false, reason: "unexpected_pagination_origin" };
        }
        if (page >= limits.maxPages) return { items, complete: false, reason: "page_cap" };
        url = nextUrl;
      }
    }

    /** GraphQL call. Returns { data, errors }. Throws only when there is no usable data. */
    async function graphql(query, variables = {}) {
      const { body } = await send(`${API_ORIGIN}/graphql`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });
      const errors = Array.isArray(body?.errors) ? body.errors : [];
      if (body?.data == null) {
        const type = errors[0]?.type;
        if (type === "RATE_LIMITED") throw new GithubError("rate_limited");
        if (type === "NOT_FOUND") throw new GithubError("not_found");
        throw new GithubError("bad_response");
      }
      return { data: body.data, errors };
    }

    async function publicCalendar(login, from, to) {
      const url = new URL(`/users/${encodeURIComponent(login)}/contributions`, PROFILE_ORIGIN);
      url.search = new URLSearchParams({ from, to }).toString();
      return (await send(url, { redirect: "error", headers: { accept: "text/html", "accept-language": "en-US" } }, true)).body;
    }

    return { rest, restPaged, graphql, publicCalendar, stats: () => ({ requests, elapsedMs: clock() - started }) };
  }
  return { lookup };
}
