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


test("audit", async ({ page, isMobile }, info) => {
  test.setTimeout(180000);
  await page.goto("/"); await submit(page, handle(info, "meera"));
  await expect(scene(page)).toBeVisible();
  await page.keyboard.press("Space");
  const total = Number(await scene(page).getAttribute("aria-valuemax"));
  const cur = page.locator("[data-scene-id]");
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  for (let n = 1; n <= total; n++) {
    await go(page, n); await page.waitForTimeout(900);
    console.log(info.project.name, await cur.getAttribute("data-scene-id"), "y+", await cur.evaluate((e) => e.scrollHeight - e.clientHeight, null, { timeout: 5000 }).catch(() => "?"));
    if ([2, 3, 5, total].includes(n)) await page.screenshot({ path: `/private/tmp/claude-502/s/891692447942/scratchpad/new-${info.project.name}-${n}.png`, scale: "css" });
  }
});
