import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const API = "http://localhost:3101";
const fixture = (n) => JSON.parse(readFileSync(new URL(`../../packages/contracts/fixtures/${n}.json`, import.meta.url), "utf8"));
// Handles are unique per project because the API caches by user.
const handle = (info, prefix) => `${prefix}-${info.project.name}`;

function watch(page) {
  const w = { wraps: 0, authRequests: 0 };
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (pathname === "/api/wrap") w.wraps++;
    if (pathname.startsWith("/api/github/") || pathname.startsWith("/api/me/")) w.authRequests++;
  });
  return w;
}
const submit = async (page, name) => {
  await page.getByLabel("GitHub username").fill(name);
  await page.getByRole("button", { name: "Show Wrap" }).click();
};
const scene = (page) => page.getByRole("progressbar", { name: "Story progress" });
const go = async (page, number) => {
  await page.getByRole("button", { name: `Go to scene ${number}`, exact: true }).click();
  // During a transition, the outgoing and incoming scenes briefly coexist.
  await expect(page.locator("[data-scene-id]")).toHaveCount(1);
};
const toEnd = async (page) => go(page, Number(await scene(page).getAttribute("aria-valuemax")));
const fulfill = (page, body, status = 200) => page.route("**/api/wrap*", (r) => r.fulfill({ status, json: body }));

test("real two-origin recap combines the calendar and public activity details", async ({ page, request, isMobile }, info) => {
  const w = watch(page);
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { value: ({ files }) => files[0].type === "image/png" },
      share: { value: async ({ files }) => { window.sharedCard = files[0].name; } },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("radio", { name: "Connect GitHub" })).toHaveCount(0);
  expect((await request.get(`${API}/api/github/session`)).status()).toBe(404);
  await submit(page, handle(info, "meera"));
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 13");
  await expect(page.getByText(/Public GitHub profile contributions through/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your GitHub Wrap 2026" })).toBeVisible();
  await go(page, 2);
  await expect(page.getByRole("heading", { name: "Let’s go, Meera Builds!" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Refactor Addict" })).toBeVisible();
  await expect(page.getByText("It worked perfectly. So naturally, you rewrote it.")).toBeVisible();
  await expect(page.locator('img[src^="https://avatars.githubusercontent.com/"]')).toBeVisible();
  await go(page, 3);
  await expect(page.getByRole("heading", { name: "Longest contribution streak" })).toBeVisible();
  await expect(page.getByText("Sep 9 – Sep 11")).toBeVisible();
  await go(page, 4);
  await expect(page.getByText("GitHub contributions", { exact: true })).toBeVisible();
  await expect(page.getByText("Commits credited by GitHub")).toHaveCount(0);
  await go(page, 5);
  const pie = page.getByRole("figure", { name: "Language distribution pie chart" });
  await expect(pie.getByRole("list", { name: "Languages by share of code bytes" })).toContainText("Other10%");
  await expect(pie.locator("[data-language-slice]").first()).toHaveCSS("background-image", /conic-gradient/);
  await expect(pie.locator("[data-language-ring]")).toHaveCSS("--pie-angle", "360deg");
  const other = pie.getByRole("button", { name: /^Other/ });
  if (isMobile) await other.tap();
  else await other.press("Enter");
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await expect(pie.locator("[data-language-center]")).toHaveText("10%Other");
  await expect(page.getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("Java", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Haskell", { exact: true })).toHaveCount(0); // big repo untouched since 2023
  await expect(page.getByText("Share of code bytes in your public, non-forked repositories pushed to in 2026.")).toBeVisible();
  await go(page, 6);
  await expect(page.getByText("September", { exact: true })).toBeVisible();
  await go(page, 7);
  await expect(page.getByRole("heading", { name: "Busiest day of the week" })).toBeVisible();
  await expect(page.getByText("Wednesday", { exact: true })).toBeVisible();
  await go(page, 8);
  await expect(page.getByRole("heading", { name: "Stars across your repositories" })).toBeVisible();
  await go(page, 9);
  await expect(page.getByRole("heading", { name: "Your top projects." })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Rank 1, example\/docs-project,/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Project rankings" })).toHaveCount(0);
  await page.getByRole("button", { name: "Go to scene 10", exact: true }).click();
  const months = page.getByRole("list", { name: "Observed active days by month" });
  const peakBar = months.locator("[data-peak=true] i");
  await expect(peakBar).toHaveCSS("transform", "matrix(1, 0, 0, 0, 0, 0)");
  await expect(peakBar).toHaveCSS("transform", "none");
  await expect(months).toContainText("October 2 active days");
  await go(page, 11);
  await expect(page.getByRole("heading", { name: "How you collaborated." })).toBeVisible();
  await expect(page.getByText("PRs opened", { exact: true })).toBeVisible();
  await go(page, 12);
  await expect(page.getByRole("heading", { name: "Your first observed commit." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Animate badge" })).toBeVisible();
  await expect(page.getByRole("link", { name: /View commit on GitHub/ })).toHaveAttribute("href", /\/commit\/refactor-0$/);
  await toEnd(page);
  await expect(page.getByRole("img", { name: /Refactor Addict.*Contributions 11.*Longest streak 3 days.*Public repo stars 40.*Busiest month September.*Busiest weekday Wednesday/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /Commits credited/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Share card" }).click();
  expect(await page.evaluate(() => window.sharedCard)).toMatch(/-github-wrap-2026\.png$/);
  expect(w.authRequests).toBe(0);
  const compare = page.getByRole("button", { name: "You vs 2025" });
  await compare.click();
  const dialog = page.getByRole("dialog", { name: "You vs 2025" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("2025 Jan 1 – Nov 30 · 2026 through Nov 27 (UTC)")).toBeVisible();
  for (const [label, values] of [
    ["Contributions", ["3", "11", "+267%"]],
    ["Longest streak (days)", ["2", "3", "+50%"]],
    ["Active days", ["2", "5", "+150%"]],
    ["Busiest month", ["November", "September", "—"]],
    ["Busiest weekday", ["Sunday", "Wednesday", "—"]],
  ]) {
    const row = dialog.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label, exact: true }) });
    await expect(row.getByRole("cell")).toHaveText(values);
  }
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(compare).toBeFocused();
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 13 of 13");
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("link", { name: "Download PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${handle(info, "meera")}-github-wrap-2026.png`);
  const png = readFileSync(await download.path());
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
  await expect(page.getByText("Choose your ending")).toHaveCount(0);

  await go(page, 1);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 13");
  expect(w.wraps).toBe(1); // navigation and replay use the original response
});

test("an unavailable public calendar uses labeled GitHub API totals", async ({ request }, info) => {
  const response = await request.get(`${API}/api/wrap?view=recap&username=${handle(info, "fallback")}`);
  expect(response.ok()).toBe(true);
  const { coverage, summary } = await response.json();
  expect(coverage.label).toMatch(/^GitHub API contributions/);
  expect(summary).toMatchObject({ calendarSource: "api", contributions: 5, streak: 2, stars: 40, previousCalendar: null });
});

test("switching editions keeps the handle", async ({ page }, info) => {
  await page.goto("/");
  const name = handle(info, "editions");
  await submit(page, name);
  await expect(page.getByRole("heading", { name: `@${name} · 2026` })).toBeVisible();
  await page.getByRole("combobox", { name: "Edition" }).selectOption("2025");
  await expect(page.getByRole("heading", { name: `@${name} · 2025` })).toBeVisible();
  await expect(page.getByRole("button", { name: "New wrap" })).toHaveCount(0);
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
  await expect(page.getByRole("button", { name: "Show Wrap" })).toBeDisabled(); // empty handle cannot be submitted
});

test("partial coverage still opens the verified story", async ({ page }, info) => {
  await page.goto("/");
  await submit(page, handle(info, "partial"));
  await expect(scene(page)).toBeVisible();
  await expect(page.getByText("Limited coverage")).toHaveCount(0);
});

test("partial fixture opens the story", async ({ page }) => {
  await fulfill(page, fixture("partial"));
  await page.goto("/");
  await submit(page, "anyone");
  await expect(page.getByRole("heading", { name: "@reviewer-ray · 2026" })).toBeVisible();
  await expect(page.getByText("Limited coverage")).toHaveCount(0);
});

test("no calendar activity still opens all nine slides and a share card", async ({ page }) => {
  await page.goto("/");
  await submit(page, "quiet-dev");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 9");
  await go(page, 7);
  await expect(page.getByText("No contributions this year yet.")).toBeVisible();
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
  const skip = page.getByRole("link", { name: "Skip to lookup" });
  await expect(skip).toBeFocused();
  await expect.poll(() => skip.evaluate((link) => {
    const { x, y, width, height } = link.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2) === link;
  })).toBe(true);
  await page.keyboard.press("Enter");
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

test("username entry, request status, and the slideshow occupy separate viewport views", async ({ page, isMobile }) => {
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
    await expect(page.getByRole("status")).toHaveText("Fetching public GitHub activity for @meera-builds.");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(page.getByLabel("GitHub username")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(scene(page)).toBeVisible();
  await expect(page.locator(".loading-screen")).toHaveCount(0);
  await expect(page.locator(".launch")).toHaveCount(0);
  const stage = await page.locator('section[aria-label="Your year in scenes"] > div[aria-live]').boundingBox();
  const progress = await page.getByRole("navigation", { name: "Jump to a scene" }).boundingBox();
  if (isMobile) expect(progress.y + progress.height).toBeLessThanOrEqual(stage.y + 1);
  else expect(progress.y + progress.height).toBeLessThanOrEqual(stage.y + 40);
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
    await expect(card).not.toHaveAttribute("data-card-design", designs.at(-1));
    designs.push(await card.getAttribute("data-card-design"));
    if (n === 2) await expect(region).not.toHaveCSS("background-color", firstColor);
  }
  expect(new Set(designs).size).toBe(designs.length);
  await go(page, 1);
  await expect(card).toHaveAttribute("data-card-design", firstDesign);
  await expect(region).toHaveCSS("background-color", firstColor);
});

test("the recap caps long stories at fifteen slides and retains the share card", async ({ page, isMobile }) => {
  const wrap = fixture("builder");
  wrap.scenes = Array.from({ length: 17 }, (_, i) => ({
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
  await expect(scene(page)).toHaveAttribute("aria-valuemax", "15");
  const visited = new Set();
  for (let i = 0; i < 9; i++) {
    const type = await card.getAttribute("data-card-design");
    visited.add(type);
    const action = card.getByRole("button", { name: actions[type], exact: true });
    if (isMobile) await action.tap();
    else await action.press("Enter");
    if (["heatmap", "ticket", "field-notes"].includes(type)) await expect(action).toHaveAttribute("aria-pressed", "true");
    if (type === "terminal") await expect(action).toHaveAttribute("aria-expanded", "true");
    await go(page, i + 2);
    await expect(card).not.toHaveAttribute("data-card-design", type);
  }
  visited.add(await card.getAttribute("data-card-design"));
  expect(visited.size).toBe(10);
  await toEnd(page);
  await expect(page.getByRole("figure", { name: "Your share card" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
});


test("mobile swipe turns slides in both directions", async ({ page, isMobile }) => {
  test.skip(!isMobile, "requires the mobile touch profile");
  const wrap = fixture("builder");
  wrap.activity = { activeDays: 20, activeWeeks: 16, repositories: 3, counts: { repo_created: 3 } };
  wrap.archetypes = {
    main: { title: "Vibe Coder", proof: "I just know it" },
    tier: { title: "Silver Consistency", proof: "You contributed in at least 16 weeks." },
  };
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, wrap.username);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(page.getByRole("heading", { name: "Vibe Coder" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Steady Builder" })).toBeVisible();
  const devtools = await page.context().newCDPSession(page);
  const swipe = async (fromY, toY) => {
    const x = 180;
    await devtools.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY }] });
    await devtools.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: (fromY + toY) / 2 }] });
    await devtools.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: toY }] });
    await expect(page.locator('[data-chapter] > div[aria-hidden="true"] > div').first()).not.toHaveCSS("transform", "none");
    await expect(page.locator('[class*="progressFill"]')).toHaveCSS("animation-play-state", "paused");
    await devtools.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(420, 160);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "2");
  await expect(page.getByRole("heading", { name: "Projects you started." })).toBeVisible();
  await swipe(160, 420);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(page.getByRole("heading", { name: "Vibe Coder" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Steady Builder" })).toBeVisible();
});

test("story follows the visible mobile viewport as browser controls move", async ({ page, isMobile }) => {
  test.skip(!isMobile, "requires the mobile viewport profile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const viewport = window.visualViewport;
    Object.defineProperties(viewport, {
      height: { value: 520, configurable: true },
      offsetTop: { value: 25, configurable: true },
    });
  });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  const story = page.locator(".result");
  const bounds = () => story.evaluate((element) => {
    const { top, height } = element.getBoundingClientRect();
    return [top, height];
  });
  await expect.poll(bounds).toEqual([25, 520]);

  await page.evaluate(() => {
    const viewport = window.visualViewport;
    Object.defineProperty(viewport, "height", { value: 700 });
    Object.defineProperty(viewport, "offsetTop", { value: 0 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect.poll(bounds).toEqual([0, 700]);
  await expect(page.getByRole("navigation", { name: "Jump to a scene" })).toBeInViewport();
});

test("every recap slide fits a phone screen without scrolling", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "requires the mobile viewport profile");
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto("/");
  await submit(page, handle(info, "meera-fit"));
  const total = Number(await scene(page).getAttribute("aria-valuemax"));
  for (let n = 1; n <= total; n++) {
    await go(page, n);
    const current = page.locator("[data-scene-id]");
    const id = await current.getAttribute("data-scene-id");
    await expect.poll(() => current.evaluate((el) => el.scrollHeight - el.clientHeight), { message: id }).toBeLessThanOrEqual(2);
    // The streak title sits low on the screen; it must reveal without a page scroll.
    if (id === "streak") await expect(current.getByText("Longest", { exact: true })).toHaveCSS("opacity", "1");
  }
});

test("a long streak fits the phone width", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "requires the mobile viewport profile");
  await page.route("**/api/wrap*", async (route) => {
    const response = await route.fetch();
    const wrap = await response.json();
    Object.assign(wrap.summary, { streak: 65, activeDays: 200, streakStart: "2026-09-09", streakEnd: "2026-11-12" });
    await route.fulfill({ response, json: wrap });
  });
  await page.goto("/");
  await submit(page, handle(info, "meera"));
  await expect(scene(page)).toBeVisible();
  const current = page.locator("[data-scene-id]");
  await go(page, 3);
  await expect(current).toHaveAttribute("data-scene-id", "streak");
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 852 });
    for (const part of [current.getByText("Nov 12", { exact: true }), current.locator('[class*="streakRuler"]'), current.getByRole("heading")]) {
      await expect.poll(() => part.evaluate((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left >= 0 && right <= innerWidth;
      }), { message: `${width}px` }).toBe(true);
    }
  }
});

test("short mobile screens can scroll to the share download", async ({ page, isMobile }) => {
  test.skip(!isMobile, "requires the mobile touch profile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 340 });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  await toEnd(page);

  const ending = page.locator('[data-chapter="ending"]');
  const download = page.getByRole("link", { name: "Download PNG" });
  await expect(download).toBeAttached();
  const devtools = await page.context().newCDPSession(page);
  const x = 160;
  for (const [index, y] of [300, 255, 210, 165, 120].entries()) {
    await devtools.send("Input.dispatchTouchEvent", { type: index ? "touchMove" : "touchStart", touchPoints: [{ x, y }] });
  }
  await devtools.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => ending.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(download).toBeInViewport();
});

test("vertical wheel scroll turns slides like reels", async ({ page, isMobile }) => {
  test.skip(isMobile, "requires desktop wheel input");
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
  const stage = page.locator('section[aria-label="Your year in scenes"] > div[aria-live]');
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 32);
  const archive = page.locator("[data-reel-archive]");
  await expect(archive).toHaveCSS("opacity", /^(?:0\.\d*[1-9]\d*|1)$/);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
  await expect(archive).toHaveCSS("opacity", "0");
  await page.mouse.wheel(0, 120);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "2");
  await page.waitForTimeout(750);
  await page.mouse.wheel(0, -120);
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "1");
});

test("slide backgrounds stay still as the story advances", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  const backdrop = page.locator('[data-chapter] > div[aria-hidden="true"]');
  await expect(page.locator("[data-reel-archive]")).toHaveCount(0);
  await expect(backdrop).toHaveCSS("animation-name", "none");
  await go(page, 2);
  expect(await backdrop.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
});

test("recap follows the requested order with interactive projects and a language pie chart", async ({ page, isMobile }) => {
  const wrap = fixture("builder");
  wrap.activity = {
    activeDays: 8, activeWeeks: 3, repositories: 25,
    counts: { repo_created: 2, release_published: 1, pr_merged: 3, commit_authored: 10, review_submitted: 2, issue_opened: 1 },
    firstCommit: { date: "2026-07-12", repo: "meera-builds/campus-map", title: "Add map", url: wrap.receipts[0].url },
    firstRelease: { date: "2026-08-05", repo: "meera-builds/campus-map", title: "v1.0.0", url: "https://github.com/meera-builds/campus-map/releases/tag/v1.0.0" },
    languageCount: 6,
    cadence: { longestStreak: 4, busiestMonth: 8, busiestMonthDays: 5,
      monthlyActiveDays: [0, 0, 0, 0, 0, 0, 3, 5, 0, 0, 0, 0] },
    topRepos: [{ name: "meera-builds/campus-map", activeDays: 5 }, { name: "example/docs", activeDays: 3 },
      { name: "example/status-dashboard", activeDays: 3 }, { name: "example/notes", activeDays: 2 }],
    languages: [{ name: "TypeScript", repositories: 10 }, { name: "JavaScript", repositories: 9 },
      { name: "HTML", repositories: 2 }, { name: "PLpgSQL", repositories: 1 }, { name: "Python", repositories: 1 }],
  };
  wrap.archetypes = {
    main: { title: "Vibe Coder", proof: "I just know it" },
    additional: [
      { title: "Commit Spammer", proof: "You authored more than 100 observed commits in each of 2 repositories." },
      { title: "The Collaborator", proof: "You reviewed work on several days." },
      { title: "Midnight Menace", proof: "You often committed at night." },
      { title: "The Steady Builder", proof: "Silver consistency across 16 observed active weeks." },
    ],
  };
  await fulfill(page, wrap);
  await page.goto("/");
  await submit(page, wrap.username);
  await expect(scene(page)).toHaveAttribute("aria-valuemax", "12");
  const archetypes = page.getByRole("list", { name: "Developer archetypes" });
  await expect(archetypes.getByRole("heading")).toHaveText([
    "Vibe Coder", "Commit Spammer", "The Collaborator", "Midnight Menace", "The Steady Builder",
  ]);
  for (const [index, [title, data]] of [
    ["Your first observed commit.", { link: "View commit on GitHub", url: wrap.activity.firstCommit.url }],
    ["Congrats on your first release this year!", { link: "View release on GitHub", url: wrap.activity.firstRelease.url }],
    ["Projects you started.", { count: 2 }],
    ["Your top projects.", { cards: ["meera-builds/campus-map", "example/docs", "example/status-dashboard"] }],
    ["Languages you used.", { count: 6 }],
    ["Your top languages.", { languages: ["TypeScript47.62%", "JavaScript42.86%", "HTML9.52%"] }],
    ["Your merged pull requests.", { count: 3 }],
  ].entries()) {
    await go(page, index + 2);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    if (data.link) await expect(page.getByRole("link", { name: new RegExp(data.link) })).toHaveAttribute("href", data.url);
    if (data.count) await expect(page.locator("[data-chapter] strong > [aria-hidden=true]")).toHaveText(String(data.count));
    if (data.languages) {
      const legend = page.getByRole("list", { name: "Languages by share of repositories shown" });
      await expect(legend.getByRole("listitem")).toHaveText(data.languages);
    }
    if (data.cards) {
      const stack = page.getByRole("button", { name: /^Rank / });
      for (const [rank, name] of data.cards.entries()) {
        await expect(stack).toHaveAttribute("aria-label", new RegExp(`^Rank ${rank + 1}, ${name},`));
        if (isMobile) await stack.tap();
        else await stack.press("Enter");
        await expect(scene(page)).toHaveAttribute("aria-valuenow", String(index + 2));
      }
      await expect(stack).toHaveAttribute("aria-label", /^Rank 1,/);
    }
  }
  await go(page, 9);
  await expect(page.getByRole("heading", { name: "Your year in activity." })).toBeVisible();
  await expect(page.getByRole("list", { name: "Observed active days by month" })).toContainText("August 5 active days");
  await expect(page.getByText("Longest streak in days")).toBeVisible();
  await go(page, 10);
  await expect(page.getByRole("heading", { name: "How you collaborated." })).toBeVisible();
  await expect(page.getByText("Reviews submitted")).toBeVisible();
  await expect(page.getByText("Issues filed")).toBeVisible();
  await expect(page.getByText("PRs opened")).toHaveCount(0);
  await go(page, 11);
  await expect(page.getByRole("heading", { name: "In August, another change added search." })).toBeVisible();
  await toEnd(page);
  await expect(page.getByRole("img", { name: /Vibe Coder.*10 commits.*4 longest streak.*TypeScript.*August led with 5 active days/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
});

test("sample cards and chapter artwork can be switched using the keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const sample = page.getByRole("button", { name: /^Sample card/ });
  await expect(sample).toHaveAccessibleName(/The Repeat Builder/);
  await page.getByRole("button", { name: "Credits", exact: true }).press("Enter");
  await expect(sample).toHaveAccessibleName(/Made the Credits/);
  await expect.poll(() => sample.locator('img[src="/wrap/pr.webp"]').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);

  const artwork = page.getByRole("button", { name: "Switch artwork" });
  await artwork.press("Enter");
  await expect(artwork.locator('[src="/wrap/pr.webp"]')).toBeVisible();
  await artwork.press("Space");
  await expect(artwork.locator('[src="/wrap/calendar.webp"]')).toBeVisible();
});

test("the reel plays by itself, pauses on hold or Space, and stops at the share card", async ({ page }) => {
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  await expect(page.getByText("Chapters", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
  const fill = page.locator('[class*="progressFill"]');
  const finish = () => fill.evaluate((el) => el.getAnimations()[0].finish());
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "2", { timeout: 8000 });

  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height - 20);
  await page.mouse.down();
  await expect(fill).toHaveCSS("animation-play-state", "paused");
  await page.mouse.up();
  await expect(fill).toHaveCSS("animation-play-state", "running");
  await page.keyboard.press("Space");
  await expect(fill).toHaveCSS("animation-play-state", "paused");
  await page.keyboard.press("Space");
  await expect(fill).toHaveCSS("animation-play-state", "running");

  await finish();
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "3");
  await finish();
  await expect(scene(page)).toHaveAttribute("aria-valuenow", "4");
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
  await expect(fill).toHaveCount(0);
});

test("reduced motion keeps the reel manual", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "meera-builds");
  await expect(scene(page)).toBeVisible();
  await expect(page.locator('[class*="progressFill"]')).toHaveCount(0);
});
