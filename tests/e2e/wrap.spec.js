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
const toEnd = async (page) => {
  const next = page.getByRole("button", { name: "Next" });
  while (await next.isEnabled()) await next.click();
};
const fulfill = (page, body, status = 200) => page.route("**/api/wrap*", (r) => r.fulfill({ status, json: body }));

test("real two-origin public journey: story, receipts, and replay", async ({ page, request }, info) => {
  const w = watch(page);
  const slideImages = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/wrap/")) slideImages.push(request.url()); });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Connect GitHub" })).toHaveCount(0);
  expect((await request.get(`${API}/api/github/session`)).status()).toBe(404);
  await submit(page, handle(info, "meera"));
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 1 of 7/);
  expect(w.wraps).toBe(1);

  await page.getByRole("button", { name: "Next" }).click();
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 2 of 7");
  await expect(page.getByRole("heading", { name: "Your year in numbers" })).toBeVisible();
  await expect(page.locator('[data-chapter="activity"] dl')).toContainText("Commits");
  await page.getByRole("button", { name: /Receipts/ }).click();
  await expect(page.locator("#receipts a")).toHaveCount(3);
  await expect(page.locator("#receipts a").first()).toHaveAttribute("href", /^https:\/\/github\.com\//);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 2 of 7"); // opening receipts keeps the scene

  await toEnd(page);
  await expect(page.locator('[data-chapter="ending"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PNG" })).toHaveCount(0);
  await expect(page.getByText("Choose your ending")).toHaveCount(0);

  await page.getByRole("button", { name: "Replay" }).click();
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 7");
  expect(w.wraps).toBe(1); // navigation, receipts, and replay use the original response
  expect(slideImages).toEqual([]);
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

test("quiet wrap: one scene with navigation disabled", async ({ page }) => {
  await fulfill(page, fixture("quiet"));
  await page.goto("/");
  await submit(page, "quiet-dev");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 1");
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Download PNG" })).toHaveCount(0);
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
  const stage = page.locator('section[aria-label="Your year in scenes"] > div[aria-live]');
  const bounds = await stage.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return [left, top, Math.abs(right - innerWidth), Math.abs(bottom - innerHeight)];
  });
  expect(bounds.every((distance) => Math.abs(distance) <= 1)).toBe(true);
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
