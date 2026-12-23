import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The demo as a new browser opens it: no previews set, so every feature has its registry default, the same
// as a new production workspace. Thirteen redesign features are on; Year and tax and invoice links wait on
// an accountant. Every other demo spec starts with the previews off (previews-off.ts) and switches on what
// it covers. Fictional demo data only.
test.describe("the demo with the default features", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  test("says thirteen of the fifteen previews are on, and the rail has Deals and Docky's page", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect(page.getByTestId("demo-mode")).toContainText("13 of 15 previews on", { timeout: 30_000 });
    if (isMobile) return;
    const rail = page.getByRole("navigation", { name: "Main" });
    await expect(rail.getByRole("link", { name: "Deals", exact: true })).toHaveAttribute("href", "/deals");
    await expect(rail.getByRole("link", { name: /^Docky/ })).toHaveAttribute("href", "/docky");
  });

  test("Settings opens every page after it has been open a while", async ({ page }) => {
    await page.clock.install();
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Connections", level: 2 })).toBeVisible({ timeout: 30_000 });
    for (const [id, name] of [["workspace", "Workspace"], ["preferences", "Preferences"], ["selling", "Your business"], ["connections", "Connections"]] as const) {
      // Past the 30 seconds a loaded slice counts as fresh: the next page still has the settings it was given.
      await page.clock.fastForward(40_000);
      await page.evaluate((hash) => { window.location.hash = hash; }, id);
      await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
      await expect(page.getByText("Something broke on our side.")).toHaveCount(0);
    }
  });

  for (const [path, heading] of [
    ["/", null],
    ["/inbox", null],
    ["/deals", "Deals"],
    ["/ledger", "Revenue"],
    ["/docky", "Docky"],
    ["/roster", null],
    ["/voice", null],
    ["/about-you", null],
    ["/offers", null],
    ["/settings", "Settings"],
  ] as const) {
    test(`${path} opens without an error`, async ({ page }) => {
      await page.goto(path);
      if (heading) await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible({ timeout: 30_000 });
      else await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Something broke on our side.")).toHaveCount(0);
      await expect(page.getByText("This page isn't here.")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${path} overflows sideways`).toBe(true);
    });
  }

  test("Today and Deals pass WCAG 2 A and AA", async ({ page }) => {
    for (const path of ["/", "/deals"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
      expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations, path).toEqual([]);
    }
  });

  test("keeps Year and tax away until an accountant has checked it", async ({ page }) => {
    await page.goto("/ledger");
    await expect(page.getByRole("heading", { name: "Revenue", level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("tab", { name: "Year and tax" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Year and tax" })).toHaveCount(0);
  });
});
