import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fictional demo data only. Posts from Instagram (flag postDetection) and payments from
// messages (flag paymentDetection) are off by default; the demo's Settings › Previews turns
// them on in this browser, as the API's flags would. Every answer is the creator's: a yes sets
// a deliverable live or opens the usual Mark paid sheet, and nothing is sent.
test.describe("posts and payments Docky noticed, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(on));
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  const dueThisWeek = (page: Page) => page.getByRole("heading", { name: /^Due this week/ });

  test("with the flags off, Today and the deal ask nothing", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.goto("/");
    await expect(dueThisWeek(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#new-posts")).toHaveCount(0);
    await expect(page.locator("#looks-paid")).toHaveCount(0);
    await page.goto("/deals/deal-expo");
    await expect(page.getByText("2 reels", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Looks paid" })).toHaveCount(0);
  });

  test("a yes on Today sets the reels live and ticks what the caption shows", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, postDetection: true });
    await page.goto("/");
    const posts = page.locator("#new-posts");
    await expect(posts).toContainText("Is this the 2 reels for Pune Run Expo?", { timeout: 30_000 });
    await expect(posts.getByRole("link", { name: /^View post on Instagram/ })).toHaveAttribute("href", "https://www.instagram.com/reel/DEMOEXPO1/");
    await noAxeViolations(page);
    await noOverflow(page);
    await posts.getByRole("button", { name: /^Yes, it's live: 2 reels/ }).click();
    await expect(page.getByText(/2 reels: live\. Ticked from the caption: .*the code/)).toBeVisible();
    await expect(posts).toHaveCount(0);

    await page.goto("/deals/deal-expo");
    await expect(page.getByText("2 of 2 delivered", { exact: false })).toBeVisible({ timeout: 30_000 });
    for (const item of [/^Accounts tagged in the post/, /^Code in the caption/, /^Campaign hashtags in the caption/, /^#ad or #collab at the start of the caption/]) {
      await expect(page.getByRole("checkbox", { name: item })).toBeChecked();
    }
    await expect(page.getByRole("checkbox", { name: /^Talking points covered/ })).not.toBeChecked();
  });

  test("Not this on the deal page forgets the post", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, postDetection: true });
    await page.goto("/deals/deal-expo");
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toBeVisible({ timeout: 30_000 });
    await noAxeViolations(page);
    await page.getByRole("button", { name: /^Not this post: 2 reels/ }).click();
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("2 reels", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toHaveCount(0);
  });

  test("a bank alert on Today opens Mark invoice paid for the balance", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, paymentDetection: true });
    await page.goto("/");
    const paid = page.locator("#looks-paid");
    await expect(paid).toContainText("₹66,080 from Pune Run Expo looks paid", { timeout: 30_000 });
    await noAxeViolations(page);
    await noOverflow(page);
    await paid.getByRole("button", { name: "Mark paid: Pune Run Expo" }).click();
    const sheet = page.getByRole("dialog", { name: "Mark invoice paid" });
    await expect(sheet.getByLabel("Received (₹)")).toHaveValue("66080");
    await sheet.getByRole("button", { name: "Mark invoice paid" }).click();
    await expect(sheet).toBeHidden();
    await expect(paid).toHaveCount(0);
  });

  test("Not a payment on the deal page forgets the message", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, paymentDetection: true });
    await page.goto("/deals/deal-expo");
    const hint = page.getByRole("region", { name: "Looks paid" });
    await expect(hint).toContainText("In your messages", { timeout: 30_000 });
    await hint.getByRole("button", { name: "Not a payment: Pune Run Expo" }).click();
    await expect(hint).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("2 reels", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Looks paid" })).toHaveCount(0);
  });

  test("once everything's delivered, Today says the invoice is next", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(dueThisWeek(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#ready-to-invoice")).toHaveCount(0);
    await page.getByRole("button", { name: /^Mark done: 45-minute session/ }).click();
    const ready = page.locator("#ready-to-invoice");
    await expect(ready).toContainText("It's delivered");
    await expect(ready).toContainText("to invoice");
    await noOverflow(page);
    await ready.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/deals\/deal-founders$/);
  });
});
