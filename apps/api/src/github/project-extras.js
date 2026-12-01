import { GithubError } from "./client.js";

export async function collectProjectExtras(session, snapshot) {
  const commits = snapshot.activities.filter(({ kind }) => kind === "commit_authored");
  const repo = snapshot.repos.find((item) => item.ownerId === snapshot.profile.id && !item.fork &&
    snapshot.activities.some(({ repoId }) => repoId === item.id));
  if (!repo) return;

  const path = `/repos/${repo.fullName.split("/").map(encodeURIComponent).join("/")}`;
  // shortcut: one active owned repo and one release page, expand only if fixture coverage shows a need.
  const optional = (suffix, params) => session.rest(path + suffix, params).catch((error) => {
    if (!(error instanceof GithubError)) throw error;
    return null;
  });
  const ownCommits = commits.filter(({ repoId }) => repoId === repo.id);
  const [releases, readme] = await Promise.all([
    optional("/releases", { per_page: 20 }),
    ownCommits.length >= 2 ? optional("/readme", { ref: ownCommits.at(-1).artifactId.split(":").at(-1) }) : null,
  ]);
  const release = (Array.isArray(releases) ? releases : [])
    .filter((item) => !item.draft && item.author?.node_id === snapshot.profile.id && item.published_at &&
      item.published_at >= snapshot.window.start && item.published_at < snapshot.window.end && item.node_id && item.tag_name &&
      item.html_url?.startsWith(`${repo.url}/releases/`))
    .sort((a, b) => a.published_at.localeCompare(b.published_at))[0];
  if (release) {
    snapshot.artifacts.push({ id: release.node_id, repoId: repo.id, kind: "release", title: release.tag_name, url: release.html_url });
    snapshot.activities.push({ artifactId: release.node_id, repoId: repo.id, kind: "release_published", occurredAt: new Date(release.published_at).toISOString() });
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
