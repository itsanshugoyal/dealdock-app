import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Instagram profile sync (flag instagramProfileSync) is off by
// default; the demo's Settings › Previews turns it on in this browser, as the API's flag would.
test.describe("Instagram profile sync in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("with the flag off, About you and the rate card don't read Instagram", async ({ page }) => {
    await previews(page, { creatorKnowledge: true });
    await page.goto("/about-you");
    await expect(page.getByRole("heading", { name: "About you", level: 1 })).toBeVisible();
    await expect(page.getByText("From Instagram", { exact: true })).toHaveCount(0);
    await expect(page.getByText("From your deals", { exact: true })).toHaveCount(0);
    await page.goto("/offers");
    const link = page.getByRole("region", { name: "Rate card link" });
    await link.getByRole("button", { name: "Create link" }).click();
    await expect(link.getByRole("link", { name: "Open" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Show my Instagram numbers" })).toHaveCount(0);
  });

  test("About you fills itself from Instagram and deals, and the rate card shows the numbers once asked", async ({ page }) => {
    test.setTimeout(90_000);
    await previews(page, { creatorKnowledge: true, instagramProfileSync: true });
    await page.goto("/about-you");
    const profile = page.getByRole("region", { name: "From Instagram" });
    await expect(profile).toContainText("@diya.moves");
    await expect(profile.getByText("Followers")).toBeVisible();
    // Filled from the profile, and marked so; the creator didn't type them.
    await expect(page.locator("#audience")).toContainText("1,42,800");
    await expect(page.locator("#audience").getByText("Instagram", { exact: true }).first()).toBeVisible();
    await noAxeViolations(page);

    // An answer worked out from the creator's own deals is kept with one tap.
    const fromDeals = page.getByRole("region", { name: "From your deals" });
    await fromDeals.getByRole("button", { name: "Add Paid within" }).click();
    await expect(page.locator("#terms")).toContainText("15 days");

    await page.goto("/offers");
    const link = page.getByRole("region", { name: "Rate card link" });
    await link.getByRole("button", { name: "Create link" }).click();
    const href = await link.getByRole("link", { name: "Open" }).getAttribute("href");
    await page.goto(href!);
    await expect(page.getByRole("heading", { level: 1, name: "@diya.moves" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Engagement", { exact: true })).toHaveCount(0);

    await page.goto("/offers");
    const stats = page.getByRole("switch", { name: "Show my Instagram numbers" });
    await stats.click();
    await expect(stats).toHaveAttribute("aria-checked", "true");
    await page.goto(href!);
    await expect(page.getByText("Engagement", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/From Instagram, updated/)).toBeVisible();
    await noAxeViolations(page);
  });
});
