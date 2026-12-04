import { expect, test } from "@playwright/test";

const handle = (info, prefix) => `${prefix}-${info.project.name}`;

test("wrapped party: create, join via link, welcome -> contributions race -> 10s streak poll -> right/wrong -> streak rank", async ({ browser }, info) => {
  test.setTimeout(90_000);
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  const guestPage = await guestContext.newPage();

  const hostUser = handle(info, "meera");
  const guestUser = handle(info, "quiet");

  await hostPage.goto("/");
  await hostPage.getByRole("link", { name: "Start a Wrapped Party" }).click();
  await expect(hostPage).toHaveURL(/\/party$/);

  await hostPage.getByLabel("Your GitHub username").first().fill(hostUser);
  await hostPage.getByLabel("Party name (optional)").fill("Ship Crew");
  await hostPage.getByRole("button", { name: "Create Party" }).click();

  await expect(hostPage.getByRole("heading", { name: "Ship Crew", exact: true })).toBeVisible();
  const code = (await hostPage.locator("[aria-label^='Party code ']").innerText()).trim();

  await guestPage.goto(`/party?code=${code}`);
  await expect(guestPage.getByRole("heading", { name: "Ship Crew", exact: true })).toBeVisible();
  await guestPage.getByLabel("Your GitHub username").fill(guestUser);
  await guestPage.getByRole("button", { name: "Join Party" }).click();

  await expect(hostPage.getByText(`@${guestUser}`)).toBeVisible();
  await expect(guestPage.getByText("Waiting for the host to start")).toBeVisible();

  await hostPage.getByRole("button", { name: "Start Wrapped Party" }).click();
  await expect(hostPage.getByRole("heading", { name: "Welcome to Ship Crew" })).toBeVisible();
  await expect(guestPage.getByRole("heading", { name: "Welcome to Ship Crew" })).toBeVisible();
  await expect(hostPage.getByText("Squad Commits")).toHaveCount(0);
  await expect(hostPage.getByRole("button", { name: "Next Slide" })).toHaveCount(0);

  await expect(hostPage.getByRole("heading", { name: "Together you made 2026 count" })).toBeVisible({ timeout: 10_000 });
  await expect(hostPage.getByText("Active days")).toBeVisible();

  await expect(hostPage.getByRole("heading", { name: "Total Contributions" })).toBeVisible({ timeout: 10_000 });
  await expect(guestPage.getByRole("heading", { name: "Total Contributions" })).toBeVisible();

  await expect(hostPage.getByRole("heading", { name: /Who held the longest 2026 streak/ })).toBeVisible({ timeout: 10_000 });
  await expect(hostPage.getByRole("button", { name: "Reveal Winner" })).toHaveCount(0);

  await hostPage.locator("label", { hasText: `@${hostUser}` }).click();
  await guestPage.locator("label", { hasText: `@${guestUser}` }).click();
  await expect(hostPage.getByText("2 of 2 voted")).toBeVisible();

  await expect(hostPage.getByRole("heading", { name: new RegExp(`@${hostUser} took #1!`) })).toBeVisible({ timeout: 15_000 });
  await expect(hostPage.getByText("You got it right!")).toBeVisible();
  await expect(guestPage.getByText(`Wrong! You picked @${guestUser}.`)).toBeVisible();
  await expect(hostPage.getByRole("button", { name: /Download/ })).toHaveCount(0);

  await expect(hostPage.getByRole("heading", { name: "Streak Leaderboard" })).toBeVisible({ timeout: 10_000 });

  await hostContext.close();
  await guestContext.close();
});
