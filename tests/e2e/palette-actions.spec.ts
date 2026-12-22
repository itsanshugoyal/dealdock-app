import { expect, test, type Page } from "@playwright/test";
import { startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. The frame has no "+" button (16 Dec, docs/redesign/2026-12-16-frame-rail-and-top-bar.md):
// its would-be actions live in the Ctrl K palette from every screen.
test.describe("the palette's global actions", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.skip(({ isMobile }) => isMobile, "Ctrl K is the desk's way in.");
  test.use({ reducedMotion: "reduce" });

  async function pick(page: Page, typed: string, option: string) {
    const palette = page.getByRole("dialog", { name: "Command palette" });
    // Right after a navigation the keyboard layer may not be listening yet: press again until it opens.
    await expect(async () => {
      if (!(await palette.isVisible())) await page.keyboard.press("Control+k");
      await expect(palette).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await palette.getByRole("combobox").fill(typed);
    await palette.getByRole("option", { name: option, exact: true }).click();
    await expect(palette).toBeHidden();
  }

  test("Record a deal opens Revenue's sheet from another screen, and Today's own sheet on Today", async ({ page }) => {
    await page.goto("/voice");
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await pick(page, "record a deal", "Record a deal…");
    await expect(page).toHaveURL(/\/ledger$/);
    await expect(page.getByRole("dialog", { name: "Record a deal" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Record a deal" })).toBeHidden();

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await pick(page, "record a deal", "Record a deal…");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("dialog", { name: "Record a deal" })).toBeVisible();
  });

  test("Share your rate card lands on the rate card; Add a creator on Instagram settings", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await pick(page, "share rate", "Share your rate card…");
    await expect(page).toHaveURL(/\/offers#rate-card$/);
    await expect(page.locator("#rate-card")).toBeInViewport();

    // The demo is a Roster, so adding a creator is offered.
    await pick(page, "add a creator", "Add a creator…");
    await expect(page).toHaveURL(/\/settings#instagram$/);
  });
});
