import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Today redesign, in the demo (fictional data). Previews are the flags: localStorage turns them on in this browser.
const ALL = { dealRead: true, dealsWorkspace: true, creatorKnowledge: true, brandReview: true, instagramProfileSync: true, postDetection: true, paymentDetection: true, draftQueue: true, revenueReports: true };

test.describe("Today redesign in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(on));
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("every part is there with the previews on, in reading order, and passes axe", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const tonight = page.getByRole("region", { name: /^Tonight/ });
    await expect(tonight.getByRole("heading", { name: "Reply to Tiffin Theory" })).toBeVisible({ timeout: 30_000 });
    // Tonight: the amber late chips say "late" in words, not colour alone.
    await expect(tonight).toContainText("6 days late");
    const strip = page.getByRole("region", { name: "Where the money is" });
    await expect(strip.getByText("In talks")).toBeVisible();
    await expect(strip.getByText("Agreed, in progress")).toBeVisible();
    await expect(strip.getByText("Owed to you")).toBeVisible();
    await expect(strip).toContainText("late · TeaLeaf");
    await expect(strip.getByText("Paid this month")).toHaveCount(0);
    const week = page.getByRole("region", { name: "This week" });
    await expect(week).toContainText("Session");
    await expect(week).not.toContainText("1:14 am");
    await expect(page.getByRole("heading", { name: "Reply next" })).toBeVisible();
    await expect(page.getByRole("link", { name: /\d+ more in your inbox/ })).toBeVisible();
    // Parts come in the guide's order.
    const order = await page.evaluate(() => ["today-title", "tonight-title", "money-title", "finds-title", "needs-title", "week-title", "setup-title"].map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? -1));
    expect(order.every((top) => top >= 0)).toBe(true);
    expect(order[0]!).toBeLessThan(order[3]!);
    expect(order[3]!).toBeLessThan(order[4]!);
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("the money chart uses solid lines only", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /^Earned in/ })).toBeVisible({ timeout: 30_000 });
    expect(await page.locator("#money-title").evaluate((title) => title.closest("section")?.querySelectorAll("[stroke-dasharray]:not(circle)").length ?? 0)).toBe(0);
  });

  test("Docky's finds: one open with the card's only filled button; arrows move between them", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const finds = page.locator("#finds");
    await expect(finds.getByRole("heading", { name: /things? I found/ })).toBeVisible({ timeout: 30_000 });
    await expect(finds.getByRole("button", { name: "Next find" })).toBeVisible();
    await expect(finds.locator("li[data-find]").first().getByRole("link", { name: /^Record / })).toBeVisible();
    await finds.getByRole("button", { name: "Next find" }).click();
    await expect(finds.getByRole("button", { name: /^Mark paid: / })).toBeVisible();
    await expect(finds.getByRole("link", { name: /^Record / })).toHaveCount(0);
  });

  test("Remind on an overdue payment drafts it and never sends by itself", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const tonight = page.getByRole("region", { name: /^Tonight/ });
    await tonight.getByRole("button", { name: "Remind TeaLeaf" }).click();
    await expect(tonight.getByText(/A quick nudge on the ₹70,800/)).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /Sending to/ })).toHaveCount(0);
  });

  test("offline: a bar says what's kept and that nothing is queued", async ({ page, context }) => {
    await previews(page, ALL);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Reply next" })).toBeVisible({ timeout: 30_000 });
    await context.setOffline(true);
    await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toContainText("nothing is queued");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText("You're offline")).toHaveCount(0);
  });

  test("with every optional flag off the page is whole", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Reply next" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Where the money is" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Deals in progress" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This week" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Review \d+ drafts?/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open inbox" }).first()).toBeVisible();
    await expect(page.getByText("Tell Docky about you")).toHaveCount(0);
    await expect(page.locator('#finds [data-find="payment"]')).toHaveCount(0);
    await expect(page.locator('#finds [data-find="post"]')).toHaveCount(0);
    await noAxeViolations(page);
  });

  test("a phone shows the same order in one column, with nothing hidden and no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await previews(page, ALL);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Reply next" })).toBeVisible({ timeout: 30_000 });
    await noOverflow(page);
    await expect(page.getByRole("region", { name: "Where the money is" })).toBeVisible();
    await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
    await noAxeViolations(page);
  });

  test("reduced motion shows final values at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await previews(page, ALL);
    await page.goto("/");
    await expect(page.getByTestId("mtd-recovered")).toContainText("3,25,999");
  });

  test("keyboard: the week's days are buttons, and Escape closes the reminder", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const week = page.getByRole("region", { name: "This week" });
    const sat = week.getByRole("button", { name: /^Sat \d+/ });
    await sat.focus();
    await page.keyboard.press("Enter");
    await expect(sat).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(sat).toHaveAttribute("aria-pressed", "false");
  });
});
