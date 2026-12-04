import { GithubError } from "./client.js";

const pathOf = (repo) => `/repos/${repo.fullName.split("/").map(encodeURIComponent).join("/")}`;

export async function listProjectReleases(session, repo) {
  let valid = true;
  const page = await session.restPaged(`${pathOf(repo)}/releases`, { per_page: 100 }, {
    pick: (body) => {
      if (Array.isArray(body)) return body;
      valid = false;
      return [];
    },
  });
  return valid ? page : { ...page, complete: false };
}

export async function collectProjectExtras(session, snapshot) {
  const start = Date.parse(snapshot.window.start);
  const end = Date.parse(snapshot.window.end);
  const owned = snapshot.repos.filter((repo) => repo.ownerId === snapshot.profile.id && !repo.fork && Date.parse(repo.createdAt) < end);
  const commits = snapshot.activities.filter(({ kind }) => kind === "commit_authored");
  const repo = owned.find((item) => snapshot.activities.some(({ repoId }) => repoId === item.id));
  const ownCommits = repo ? commits.filter(({ repoId }) => repoId === repo.id) : [];
  const readme = ownCommits.length >= 2
    ? await session.rest(`${pathOf(repo)}/readme`, { ref: ownCommits.at(-1).artifactId.split(":").at(-1) }).catch((error) => {
      if (!(error instanceof GithubError)) throw error;
      return null;
    }) : null;

  const seenReleases = new Set();
  for (const project of owned) {
    let page;
    try {
      page = await listProjectReleases(session, project);
    } catch (error) {
      if (!(error instanceof GithubError)) throw error;
      if (["budget", "auth", "rate_limited"].includes(error.kind)) break;
      continue;
    }
    for (const release of page.items) {
      const { node_id: id, author, draft, published_at: date, tag_name: title, html_url: url } = release;
      const published = Date.parse(date);
      if (!id || !title || seenReleases.has(id) || draft || author?.node_id !== snapshot.profile.id ||
          !Number.isFinite(published) || published < start || published >= end || !url?.startsWith(`${project.url}/releases/`)) continue;
      seenReleases.add(id);
      snapshot.artifacts.push({ id, repoId: project.id, kind: "release", title, url });
      snapshot.activities.push({ artifactId: id, repoId: project.id, kind: "release_published", occurredAt: new Date(published).toISOString() });
    }
    if (["deadline", "request_cap", "auth", "rate_limited"].includes(page.reason)) break;
  }
  if (readme?.encoding === "base64" && typeof readme.content === "string" && readme.content.length <= 16_384 &&
      readme.html_url?.startsWith(`${repo.url}/blob/`)) {
    const text = Buffer.from(readme.content, "base64").toString("utf8");
    if (text.startsWith("# React + Vite") && text.includes("This template provides a minimal setup to get React working in Vite with HMR") &&
        text.includes("@vitejs/plugin-react") && text.includes("@vitejs/plugin-react-swc")) {
      snapshot.starterReadme = { repoId: repo.id, url: readme.html_url, date: ownCommits.at(-1).occurredAt };
    }
  }
}
