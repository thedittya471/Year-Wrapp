// Combine collector results into the Snapshot record (plan section 6).
// Deterministic: equivalent evidence in any order gives the same snapshot.

export const SCOPE_VERSION = 10; // bump when what is collected changes
export const RULES_VERSION = 22; // bump when selection rules or copy change
export const SOURCES = ["profile", "discovery", "owned_repos", "projects", "collaboration"];

const byKey = (...keys) => (a, b) => {
  for (const k of keys) {
    const x = String(a[k] ?? "");
    const y = String(b[k] ?? "");
    if (x !== y) return x < y ? -1 : 1; // code-unit order: same on every host, unlike localeCompare
  }
  return 0;
};
const inWindow = (w, iso) => iso >= w.start && iso < w.end;

// Status is what was true at the window end; a merge after the cutoff must not leak in.
function clip(a, window) {
  if (a.kind !== "pr") return a;
  const mergedAt = a.mergedAt && a.mergedAt < window.end ? a.mergedAt : null;
  const closedAt = a.closedAt && a.closedAt < window.end ? a.closedAt : null;
  return { ...a, mergedAt, closedAt, state: mergedAt ? "merged" : closedAt ? "closed" : "open" };
}

/**
 * discovery: result of discover() (required). projects / collaboration: collector result,
 * or { failed: "<reason>" }, or undefined when the collector did not run.
 */
export function buildSnapshot({ year, window, collectedAt, discovery, projects, collaboration }) {
  const parts = { projects, collaboration };
  const ok = (p) => p && !p.failed;

  // repos: first record wins, but a later one may fill a missing license
  const repos = new Map();
  for (const r of [...discovery.repos, ...(ok(collaboration) ? collaboration.repos : [])]) {
    const have = repos.get(r.id);
    if (!have) repos.set(r.id, r);
    else if (have.license == null && r.license != null) repos.set(r.id, { ...have, license: r.license, licenseCheckedAt: r.licenseCheckedAt });
  }

  const activities = new Map();
  const artifactPool = new Map();
  for (const p of Object.values(parts).filter(ok)) {
    for (const a of p.artifacts) artifactPool.set(a.id, a);
    for (const a of p.activities) if (inWindow(window, a.occurredAt)) activities.set(`${a.artifactId}|${a.kind}`, a);
  }
  const sortedActivities = [...activities.values()].sort(byKey("occurredAt", "artifactId", "kind"));
  const live = new Set(sortedActivities.map((a) => a.artifactId));
  const artifacts = [...artifactPool.values()].filter((a) => live.has(a.id)).map((a) => clip(a, window)).sort(byKey("id"));

  // origins are flashbacks: strictly before the window, never counted
  const origins = new Map();
  if (ok(projects)) for (const o of projects.origins) if (o.occurredAt < window.start) origins.set(o.artifactId, o);

  // coverage: every source is present; one that did not report is unknown, never complete
  const reported = new Map();
  for (const c of [...discovery.coverage, ...(ok(projects) ? projects.coverage : []), ...(ok(collaboration) ? collaboration.coverage : [])]) reported.set(c.source, c);
  const coverage = SOURCES.map((source) => {
    if (reported.has(source)) return reported.get(source);
    const failed = parts[source]?.failed;
    return { source, state: "unknown", reason: failed ?? "not_collected" };
  });

  return {
    profile: discovery.profile, year, window: { start: window.start, end: window.end }, collectedAt,
    scopeVersion: SCOPE_VERSION, rulesVersion: RULES_VERSION,
    repos: [...repos.values()].sort(byKey("id")), artifacts, activities: sortedActivities,
    ...(projects?.boundaryCommits?.length && { boundaryCommits: projects.boundaryCommits }),
    origins: [...origins.values()].sort(byKey("occurredAt", "artifactId")),
    coverage, calendar: discovery.calendar ?? null, restricted: discovery.restricted === true,
  };
}

export const isComplete = (s) => s.coverage.every((c) => c.state === "complete");
export const activeDates = (s) => [...new Set(s.activities.map((a) => a.occurredAt.slice(0, 10)))].sort();
