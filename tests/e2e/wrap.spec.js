import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const API = "http://localhost:3101";
const fixture = (n) => JSON.parse(readFileSync(new URL(`../../packages/contracts/fixtures/${n}.json`, import.meta.url), "utf8"));
// Handles are unique per project because the API caches by user.
const handle = (info, prefix) => `${prefix}-${info.project.name}`;

function watch(page) {
  const w = { wraps: 0 };
  page.on("request", (r) => { if (r.url().includes("/api/wrap")) w.wraps++; });
  return w;
}
const submit = async (page, name) => {
  await page.getByLabel("GitHub username").fill(name);
  await page.getByRole("button", { name: "Start" }).click();
};
const scene = (page) => page.getByRole("progressbar", { name: "Story progress" });
const go = (page, number) => page.getByRole("button", { name: `Go to scene ${number}`, exact: true }).click();
const toEnd = async (page) => go(page, Number(await scene(page).getAttribute("aria-valuemax")));
const fulfill = (page, body, status = 200) => page.route("**/api/wrap*", (r) => r.fulfill({ status, json: body }));

test("real two-origin public journey: story, receipts, and replay", async ({ page, request }, info) => {
  const w = watch(page);
  const slideImages = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/wrap/")) slideImages.push(request.url()); });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Connect GitHub" })).toHaveCount(0);
  expect((await request.get(`${API}/api/github/session`)).status()).toBe(404);
  await submit(page, handle(info, "meera"));
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 1 of [0-9]+/);
  expect(Number(await scene(page).getAttribute("aria-valuemax"))).toBeGreaterThan(4);
  expect(w.wraps).toBe(1);

  await go(page, 2);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 2 of [0-9]+/);
  await expect(page.getByRole("paragraph").and(page.getByText("July 12", { exact: true }))).toBeVisible();
  await expect(page.getByRole("heading", { name: "Campus-map took shape." })).toBeVisible();
  await expect(page.getByText("“Add map” → “Add search” by August 20.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Look how far you went." })).toHaveCount(0);
  await page.getByRole("button", { name: /Receipts/ }).click();
  await expect(page.getByRole("heading", { name: "Look how far you went." })).toBeVisible();
  await expect(page.locator("#receipts")).toContainText("Commits");
  await expect(page.locator("#receipts a")).toHaveCount(3);
  await expect(page.locator("#receipts a").first()).toHaveAttribute("href", /^https:\/\/github\.com\//);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 2 of [0-9]+/); // opening receipts keeps the scene
  await page.getByRole("button", { name: /Receipts/ }).click();

  await go(page, 3);
  await expect(page.getByRole("heading", { name: "The repos you came back to." })).toBeVisible();
  await go(page, 4);
  await expect(page.locator('[data-chapter="crossing"]')).toBeVisible();

  await toEnd(page);
  await expect(page.locator('[data-chapter="ending"]')).toBeVisible();
  await expect(page.getByRole("heading", { name: "From your repo to someone else’s." })).toBeVisible();
  await expect(page.getByRole("img", { name: /The Repeat Builder.*active days.*commits.*pr merged/i })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("link", { name: "Download PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${handle(info, "meera")}-github-wrap-2026.png`);
  const png = readFileSync(await download.path());
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
  await expect(page.getByText("Choose your ending")).toHaveCount(0);

  await go(page, 1);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 1 of [0-9]+/);
  expect(w.wraps).toBe(1); // navigation, receipts, and replay use the original response
  expect([...new Set(slideImages)]).toEqual(["http://localhost:3100/wrap/calendar.jpg"]);
});

test("switching editions keeps the handle", async ({ page }, info) => {
  await page.goto("/");
  const name = handle(info, "editions");
  await submit(page, name);
  await expect(page.getByRole("heading", { name: `@${name} · 2026` })).toBeVisible();
  await page.getByRole("combobox", { name: "Edition" }).selectOption("2025");
  await expect(page.getByRole("heading", { name: `@${name} · 2025` })).toBeVisible();
  await page.getByRole("button", { name: "New wrap" }).click();
  await expect(page.getByLabel("GitHub username")).toHaveValue(name);
});

test("cross-origin: CORS is enforced by the real API", async ({ page }) => {
  await page.goto("/");
  const probe = (base) => page.evaluate((b) => fetch(`${b}/api/wrap?username=cors-probe`).then(() => "readable", () => "blocked"), base);
  expect(await probe(API)).toBe("readable");
  expect(await probe("http://localhost:3102")).toBe("blocked"); // that API allows a different origin
});

test("missing account: field error beside the preserved input, no story", async ({ page }, info) => {
  await page.goto("/");
  const name = handle(info, "ghost");
  await submit(page, name);
  await expect(page.locator("#username-error")).toHaveText("We couldn't find that GitHub user.");
  await expect(page.getByLabel("GitHub username")).toHaveValue(name);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await page.getByLabel("GitHub username").fill("");
  await expect(page.getByRole("button", { name: "Start" })).toBeDisabled(); // empty handle cannot be submitted
});

test("partial coverage shows a notice and the verified story", async ({ page }, info) => {
  await page.goto("/");
  await submit(page, handle(info, "partial"));
  await expect(page.locator(".notice")).toContainText("Limited coverage");
  await expect(scene(page)).toBeVisible();
});

test("partial fixture: notice and card", async ({ page }) => {
  await fulfill(page, fixture("partial"));
  await page.goto("/");
  await submit(page, "anyone");
  await expect(page.locator(".notice")).toBeVisible();
  await expect(page.getByRole("heading", { name: "@reviewer-ray · 2026" })).toBeVisible();
});

test("one-commit wrap shows a language card before the finale", async ({ page }) => {
  await page.goto("/");
  await submit(page, "one-commit");
  const total = Number(await scene(page).getAttribute("aria-valuemax"));
  await go(page, total - 1);
  await expect(page.getByRole("heading", { name: "TypeScript", exact: true })).toBeVisible();
  await toEnd(page);
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
});

test("quiet wrap: the workshop leads to a share card", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { value: ({ files }) => files[0].type === "image/png" },
      share: { value: async ({ files }) => { window.sharedCard = files[0].name; } },
    });
  });
  await fulfill(page, fixture("quiet"));
  await page.goto("/");
  await submit(page, "quiet-dev");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 2");
  await toEnd(page);
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
  await page.getByRole("button", { name: "Share card" }).click();
  expect(await page.evaluate(() => window.sharedCard)).toMatch(/-github-wrap-2026\.png$/);
});

test("API outage then retry (real API)", async ({ page, request }, info) => {
  await page.goto("/");
  const name = handle(info, "flaky");
  await request.post(`${API}/__test/outage/1`);
  await submit(page, name);
  await expect(page.locator(".error[role=alert]")).toContainText("isn't responding");
  await expect(page.getByRole("progressbar")).toHaveCount(0); // an outage never becomes an empty-year story
  await expect(page.getByLabel("GitHub username")).toHaveValue(name);
  await request.post(`${API}/__test/outage/0`);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(scene(page)).toBeVisible();
});

test("unreachable API is reported as offline and is recoverable", async ({ page }) => {
  await page.route("**/api/wrap*", (r) => r.abort());
  await page.goto("/");
  await submit(page, "someone");
  await expect(page.locator(".error[role=alert]")).toContainText("offline");
  await page.unroute("**/api/wrap*");
  await fulfill(page, fixture("builder"));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(scene(page)).toBeVisible();
});

test("a throttled request shows the retry time", async ({ page }) => {
  await fulfill(page, fixture("error"), 429);
  await page.goto("/");
  await submit(page, "busy");
  await expect(page.locator(".error[role=alert]")).toContainText("You can try again after");
});

test("keyboard-only: enter a handle and finish the story", async ({ page, isMobile }) => {
  test.skip(isMobile, "no physical keyboard on the mobile profile");
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("GitHub username")).toBeFocused();
  await page.keyboard.type("meera-builds");
  await page.keyboard.press("Enter");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 4");
  await expect(page.locator("#result-heading")).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 4 of 4");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 4 of 4");
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 3 of 4");
});

test("reduced motion removes the scene animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "motion");
  await expect(scene(page)).toBeVisible();
  const name = await page.locator('section[aria-label="Your year in scenes"] > div[aria-live]').evaluate((e) => getComputedStyle(e).animationName);
  expect(name).toBe("none");
  await expect(page.locator(".expedition-terrain canvas")).toHaveCount(0);
});

test("username entry, animated loading, and the slideshow occupy separate viewport views", async ({ page }) => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/wrap*", async (route) => {
    await pending;
    await route.fulfill({ json: fixture("builder") });
  });
  await page.goto("/");
  await expect(page.locator(".launch")).toBeVisible();
  await submit(page, "meera-builds");
  try {
    await expect(page.getByRole("heading", { name: "Mapping your year." })).toBeFocused();
    await expect(page.locator(".scanner-sweep")).toHaveCSS("animation-name", "scan");
    await expect(page.getByLabel("GitHub username")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(scene(page)).toBeVisible();
  await expect(page.locator(".loading-screen")).toHaveCount(0);
  await expect(page.locator(".launch")).toHaveCount(0);
  const stage = await page.locator('section[aria-label="Your year in scenes"] > div[aria-live]').boundingBox();
  const progress = await page.getByRole("navigation", { name: "Jump to a scene" }).boundingBox();
  const next = await page.getByRole("button", { name: "Continue", exact: true }).boundingBox();
  expect(stage.y).toBeGreaterThanOrEqual(progress.y + progress.height - 1);
  expect(stage.y + stage.height).toBeLessThan(next.y);
  expect(next.height).toBeGreaterThanOrEqual(44);
  expect(next.y + next.height).toBeLessThanOrEqual(page.viewportSize().height);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "2");
});

test("canceling a lookup restores the username form", async ({ page }) => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/wrap*", async (route) => {
    await pending;
    await route.abort();
  });
  await page.goto("/");
  await submit(page, "meera-builds");
  try {
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByLabel("GitHub username")).toBeFocused();
    await expect(page.getByLabel("GitHub username")).toHaveValue("meera-builds");
    await expect(scene(page)).toHaveCount(0);
  } finally {
    release();
  }
});

test("each slide has a distinct design and automatic colors without playback or palette controls", async ({ page }) => {
  const wrap = fixture("builder");
  wrap.scenes[0].visual = "repo";
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, "meera-builds");
  const card = page.locator("[data-card-design]");
  await expect(page.getByLabel("Card palette")).toHaveCount(0);
  for (const name of ["Previous", "Next", "Replay"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  const firstDesign = await card.getAttribute("data-card-design");
  const region = page.getByRole("region", { name: "Your year in scenes" });
  const firstColor = await region.evaluate((element) => getComputedStyle(element).backgroundColor);
  const designs = [firstDesign];
  const total = Number(await scene(page).getAttribute("aria-valuemax"));
  for (let n = 2; n <= total; n++) {
    await go(page, n);
    designs.push(await card.getAttribute("data-card-design"));
    if (n === 2) await expect(region).not.toHaveCSS("background-color", firstColor);
  }
  expect(new Set(designs).size).toBe(designs.length);
  await go(page, 1);
  await expect(card).toHaveAttribute("data-card-design", firstDesign);
  await expect(region).toHaveCSS("background-color", firstColor);
});

test("all ten card components render and their local controls respond", async ({ page, isMobile }) => {
  const wrap = fixture("builder");
  wrap.scenes = Array.from({ length: 11 }, (_, i) => ({
    ...wrap.scenes[i % wrap.scenes.length], id: `component-${i}`,
  }));
  wrap.scenes[0].visual = "repo";
  const actions = {
    orbit: "Rotate compass", heatmap: "Invert tiles", summit: "Shift terrain", terminal: "Show scene metadata",
    signal: "Sweep radar", ticket: "Fold stub", blueprint: "Change route", "field-notes": "Mark this page",
    medal: "Animate badge", aurora: "Shift light",
  };
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, wrap.username);
  const card = page.locator("[data-card-design]");
  const visited = new Set();
  for (let i = 0; i < 10; i++) {
    const type = await card.getAttribute("data-card-design");
    visited.add(type);
    const action = card.getByRole("button", { name: actions[type], exact: true });
    if (isMobile) await action.tap();
    else await action.press("Enter");
    if (["heatmap", "ticket", "field-notes"].includes(type)) await expect(action).toHaveAttribute("aria-pressed", "true");
    if (type === "terminal") await expect(action).toHaveAttribute("aria-expanded", "true");
    if (i < 9) await go(page, i + 2);
  }
  expect(visited.size).toBe(10);
});


test("mobile swipe turns slides in both directions", async ({ page, isMobile }) => {
  test.skip(!isMobile, "requires the mobile touch profile");
  const wrap = fixture("builder");
  wrap.archetypes = {
    main: { title: "The Explorer", proof: "You worked in several projects." },
    tier: { title: "Silver Consistency", proof: "You contributed in at least 16 weeks." },
  };
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, wrap.username);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
  const devtools = await page.context().newCDPSession(page);
  const swipe = async (from, to) => {
    const y = 300;
    await devtools.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
    await devtools.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: (from + to) / 2, y }] });
    await devtools.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: to, y }] });
    await expect(page.locator('[data-chapter] > div[aria-hidden="true"] > div').first()).not.toHaveCSS("transform", "none");
    await devtools.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(280, 120);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "2");
  await swipe(120, 280);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");

  await go(page, Number(await scene(page).getAttribute("aria-valuemax")) - 2);
  await expect(page.getByRole("heading", { name: "The Explorer" })).toBeVisible();
  await swipe(280, 120);
  await expect(page.getByRole("heading", { name: "Silver Consistency" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Explorer" })).toHaveCount(0);
  await swipe(120, 280);
  await expect(page.getByRole("heading", { name: "The Explorer" })).toBeVisible();
});

test("slide backgrounds stay still as the story advances", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  const backdrop = page.locator('[data-chapter] > div[aria-hidden="true"]');
  await expect(backdrop).toHaveCSS("animation-name", "none");
  await go(page, 2);
  expect(await backdrop.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
});

test("story moments lead into related graphs and rankings before the share card", async ({ page }) => {
  const wrap = fixture("builder");
  wrap.activity = {
    activeDays: 8, activeWeeks: 3, repositories: 2,
    counts: { repo_created: 2, review_submitted: 3, issue_opened: 1, release_published: 1 },
    cadence: { longestStreak: 4, busiestMonth: 8, busiestMonthDays: 5,
      monthlyActiveDays: [0, 0, 0, 0, 0, 0, 3, 5, 0, 0, 0, 0] },
    calendar: { contributions: 35, restrictedContributions: 6 },
    topRepos: [{ name: "meera-builds/campus-map", activeDays: 5 }, { name: "example/docs", activeDays: 3 },
      { name: "example/status-dashboard", activeDays: 3 }, { name: "example/notes", activeDays: 2 }],
    languages: [{ name: "TypeScript", repositories: 10 }, { name: "JavaScript", repositories: 9 },
      { name: "HTML", repositories: 2 }, { name: "PLpgSQL", repositories: 1 }, { name: "Python", repositories: 1 }],
    rhythm: { timeZone: "Asia/Kolkata", commitDays: 6, nightDays: 3 },
  };
  wrap.archetypes = {
    main: { title: "The Explorer", proof: "You worked in several projects." },
    tier: { title: "Silver Consistency", proof: "Your contribution record earned this." },
  };
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, wrap.username);
  await expect(scene(page)).toHaveAttribute("aria-valuemax", String(wrap.scenes.length + 10));
  for (const [index, [title, detail]] of [
    ["It started in July with campus-map.", "GitHub evidence"],
    ["The repos you came back to.", "meera-builds/campus-map"],
    ["Your go-to languages.", "TypeScript"],
    ["In August, another change added search.", "GitHub evidence"],
    ["August was your busiest month.", "5 active days"],
    ["You kept coming back.", "Consecutive active days"],
    ["You shipped a release.", "Releases published"],
    ["When you hit commit.", "Asia/Kolkata"],
    ["Look how far you went.", "Observed active days"],
    ["The view from GitHub.", "Restricted contributions"],
    ["The Explorer", "You worked in several projects."],
  ].entries()) {
    await go(page, 2 + index);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("[data-chapter]")).toContainText(detail);
    await expect(page.locator("#receipts")).toHaveCount(0);
    if (title === "Your go-to languages.") {
      const podium = page.getByRole("list", { name: "Language podium" });
      const positions = await Promise.all(["JavaScript", "TypeScript", "HTML"].map(async (name) =>
        (await podium.getByText(name, { exact: true }).boundingBox()).x));
      expect(positions[0]).toBeLessThan(positions[1]);
      expect(positions[1]).toBeLessThan(positions[2]);
      const remaining = page.getByRole("list", { name: "Additional languages" });
      await expect(remaining).toContainText("PLpgSQL");
      await expect(remaining).toContainText("Python");
    }
    if (title === "The repos you came back to.") {
      const podium = page.getByRole("list", { name: "Repository podium" });
      const positions = await Promise.all(["example/docs", "meera-builds/campus-map", "example/status-dashboard"].map(async (repo) =>
        (await podium.getByRole("listitem").filter({ hasText: repo }).boundingBox()).x));
      expect(positions[0]).toBeLessThan(positions[1]);
      expect(positions[1]).toBeLessThan(positions[2]);
      await expect(podium.getByText("Rank 02", { exact: true })).toHaveCount(2);
      await expect(page.getByRole("list", { name: "Additional repositories" })).toContainText("example/notes");
    }
    if (title === "August was your busiest month.") {
      const scrubber = page.getByRole("slider", { name: "Explore your months" });
      await expect(scrubber).toHaveAttribute("aria-valuetext", "August: 5 active days");
      await scrubber.press("ArrowLeft");
      await expect(scrubber).toHaveAttribute("aria-valuetext", "July: 3 active days");
      await expect(scene(page)).toHaveAttribute("aria-valuenow", String(2 + index));
      await page.getByRole("button", { name: "June: 0 active days" }).click();
      await expect(scrubber).toHaveAttribute("aria-valuetext", "June: 0 active days");
    }
  }
  const achievements = page.locator('[data-chapter="achievements"]');
  await expect(achievements).toContainText("Badge 1 of 2");
  await expect(achievements.getByRole("heading", { name: "Silver Consistency" })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(achievements.getByRole("heading", { name: "Silver Consistency" })).toBeVisible();
  await expect(achievements).toContainText("Badge 2 of 2");
  await expect(achievements.getByRole("heading", { name: "The Explorer" })).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(achievements.getByRole("heading", { name: "The Explorer" })).toBeVisible();
  await toEnd(page);
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
});
