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
const png = (path) => { const d = readFileSync(path); return { sig: d.subarray(1, 4).toString(), w: d.readUInt32BE(16), h: d.readUInt32BE(20) }; };
async function download(page, button, testInfo) {
  const [d] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = testInfo.outputPath(`card-${Date.now()}.png`);
  await d.saveAs(path);
  return { name: d.suggestedFilename(), ...png(path) };
}
const fulfill = (page, body, status = 200) => page.route("**/api/wrap*", (r) => r.fulfill({ status, json: body }));

test("real two-origin journey: story, receipt, alternate card, download, replay", async ({ page }, info) => {
  const w = watch(page);
  await page.goto("/");
  await submit(page, handle(info, "meera"));
  await expect(scene(page)).toHaveAttribute("aria-valuetext", /Scene 1 of 5/);
  expect(w.wraps).toBe(1);

  await page.getByRole("button", { name: "Next" }).click();
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 2 of 5");
  await page.getByRole("button", { name: /Receipts/ }).click();
  await expect(page.locator("#receipts a")).toHaveCount(3);
  await expect(page.locator("#receipts a").first()).toHaveAttribute("href", /^https:\/\/github\.com\//);
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 2 of 5"); // opening receipts keeps the scene

  await toEnd(page);
  await page.getByRole("radio", { name: "Made the Credits" }).check();
  await expect(page.getByTestId("card-preview")).toContainText("Made the Credits");
  const first = await download(page, page.getByRole("button", { name: "Download PNG" }), info);
  expect(first).toMatchObject({ name: `github-wrap-2026-${handle(info, "meera")}.png`, sig: "PNG", w: 1080, h: 1920 });
  const again = await download(page, page.getByRole("button", { name: "Download PNG" }), info);
  expect(again).toMatchObject({ w: 1080, h: 1920 });

  await page.getByRole("button", { name: "Replay" }).click();
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 5");
  expect(w.wraps).toBe(1); // navigation, receipts, card choice, download, replay: no further wrap requests
});

test("switching editions keeps the handle", async ({ page }, info) => {
  await page.goto("/");
  const name = handle(info, "editions");
  await submit(page, name);
  await expect(page.getByRole("heading", { name: `@${name} · 2026` })).toBeVisible();
  await page.getByRole("combobox", { name: "Edition" }).selectOption("2025");
  await expect(page.getByRole("heading", { name: `@${name} · 2025` })).toBeVisible();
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

test("quiet wrap: one scene and nothing to download", async ({ page }) => {
  await fulfill(page, fixture("quiet"));
  await page.goto("/");
  await submit(page, "quiet-dev");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 1");
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  await expect(page.getByText("nothing to download")).toBeVisible();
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

test("keyboard-only: enter a handle, finish the story, choose a card, download", async ({ page, isMobile }, info) => {
  test.skip(isMobile, "no physical keyboard on the mobile profile");
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("GitHub username")).toBeFocused();
  await page.keyboard.type("meera-builds");
  await page.keyboard.press("Enter");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 1 of 4");
  await page.locator("body").click({ position: { x: 5, y: 5 } }); // leave the input so arrows drive the story
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 4 of 4");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("aria-valuetext", "Scene 4 of 4");
  await page.getByRole("radio", { name: "Wait, I Made That?" }).focus();
  await page.keyboard.press("ArrowDown"); // radio group: next option
  await expect(page.getByRole("radio", { name: "Made the Credits" })).toBeChecked();
  await page.getByRole("button", { name: "Download PNG" }).focus();
  const [d] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  const path = info.outputPath("kb.png");
  await d.saveAs(path);
  expect(png(path)).toMatchObject({ w: 1080, h: 1920 });
});

test("reduced motion removes the scene animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fulfill(page, fixture("builder"));
  await page.goto("/");
  await submit(page, "motion");
  await expect(scene(page)).toBeVisible();
  const name = await page.locator('section[aria-label="Your year in scenes"] > div[aria-live]').evaluate((e) => getComputedStyle(e).animationName);
  expect(name).toBe("none");
});
