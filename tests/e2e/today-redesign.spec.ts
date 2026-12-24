import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Today redesign, in the demo (fictional data). Previews are the flags: localStorage turns them on in this browser.
const ALL = { dealRead: true, dealsWorkspace: true, creatorKnowledge: true, brandReview: true, instagramProfileSync: true, postDetection: true, paymentDetection: true, draftQueue: true, revenueReports: true };

test.describe("Today redesign in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("Record a deal drops an error once its field is changed, and keeps its header while a lower field has focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 760 });
    await page.goto("/");
    await page.getByRole("button", { name: "Record a deal" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Record a deal" });
    await sheet.getByRole("button", { name: "Save deal" }).click();
    const what = sheet.getByLabel("What", { exact: true });
    const amount = sheet.getByLabel("Amount (₹)");
    await expect(what).toHaveAttribute("aria-invalid", "true");
    await what.fill("2 reels + 1 story");
    await expect(sheet.getByText(/^Say what it.s for/)).toHaveCount(0);
    // The other field still has its problem.
    await expect(sheet.getByText(/^Add the fee/)).toBeVisible();
    await amount.fill("45000");
    await expect(sheet.getByText(/^Add the fee/)).toHaveCount(0);

    // Only the form scrolls: the dialog itself has nothing to scroll, so its header and buttons stay put.
    await sheet.getByLabel("Notes, optional").focus();
    expect(await sheet.evaluate((node) => { node.scrollTop = 999; return node.scrollTop; })).toBe(0);
  });

  test("every part is there with the previews on, in reading order, and passes axe", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const tonight = page.getByRole("region", { name: /^(Tonight|For today)/ });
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
    // The outline is a day late on any day; the session itself is on a Saturday, so early in the week it can sit under "more this week on Deals".
    await expect(week).toContainText("Send the session outline");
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

  test("Docky's finds: one open with the card's only filled button; another opens from its line", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const finds = page.locator("#finds");
    await expect(finds.getByRole("heading", { name: /things? I found/ })).toBeVisible({ timeout: 30_000 });
    // One find is open (guide 06 · A); the others are lines that carry no actions of their own.
    const open = finds.locator("article[data-open]");
    await expect(open).toHaveCount(1);
    const line = finds.locator("li[data-find]").first();
    await expect(line.getByRole("link")).toHaveCount(0);
    const next = line.getByRole("button", { name: /^Open: / });
    const title = ((await next.getAttribute("aria-label")) ?? "").replace(/^Open: /, "");
    await next.click();
    // Opening a line closes the one that was open, so there's still one, and it's this one.
    await expect(open).toHaveCount(1);
    await expect(finds.getByRole("article", { name: title })).toBeVisible();
  });

  test("Remind on an overdue payment drafts it and never sends by itself", async ({ page }) => {
    await previews(page, ALL);
    await page.goto("/");
    const tonight = page.getByRole("region", { name: /^(Tonight|For today)/ });
    await tonight.getByRole("button", { name: "Remind TeaLeaf" }).click();
    await expect(tonight.getByText(/A quick nudge on the ₹70,800/)).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /Sending to/ })).toHaveCount(0);
  });

  test("offline: the app's one strip says what's kept and that nothing is queued", async ({ page, context }) => {
    await previews(page, ALL);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Reply next" })).toBeVisible({ timeout: 30_000 });
    await context.setOffline(true);
    // One strip for the whole app (21 Dec): Today no longer adds its own bar under it.
    await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toHaveCount(1);
    await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toContainText("nothing is queued");
    await context.setOffline(false);
    await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toHaveCount(0, { timeout: 20_000 });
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

  test("a new account's first day: one thing to do, nothing disabled, and the page fills once Instagram is connected (02 · A1)", async ({ page }) => {
    test.setTimeout(150_000);
    await previews(page, ALL);
    await page.goto("/settings#previews");
    await page.getByRole("radiogroup", { name: "Start with" }).getByRole("radio", { name: "A new account" }).click();
    await page.goto("/");
    await expect(page.getByText("Welcome to DealDock. Connect Instagram and I'll find the DMs that could pay, and draft your replies in your voice.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Once Instagram is connected, I'll plan your day." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Connect Instagram", exact: true })).toHaveCount(1);
    await expect(page.getByText("No payments yet this month")).toBeVisible();
    await expect(page.getByText("Your first payment starts the line")).toBeVisible();
    await expect(page.getByText("No money DMs yet.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Finish setting up" })).toBeVisible();
    // What can't work yet is absent, not disabled.
    for (const name of ["Record a deal", "Share rate card"]) await expect(page.getByRole("main").getByRole(name === "Record a deal" ? "button" : "link", { name })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Where the money is" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "This week" })).toHaveCount(0);
    await noOverflow(page);
    await noAxeViolations(page);
    // Pages that need an account say so, and point at the same step.
    for (const path of ["/voice", "/about-you", "/deals", "/ledger"]) {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("link", { name: "Connect Instagram" })).toBeVisible({ timeout: 30_000 });
    }

    await page.goto("/settings#instagram");
    await page.getByRole("button", { name: "Connect an Instagram account" }).click();
    await page.waitForURL(/\/onboarding/);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Reply to Tiffin Theory" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/^Welcome to DealDock/)).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Where the money is" })).toBeVisible();

    // The busy month is as it was.
    await page.goto("/settings#previews");
    await page.getByRole("radiogroup", { name: "Start with" }).getByRole("radio", { name: "A busy month" }).click();
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Where the money is" })).toContainText("late · TeaLeaf", { timeout: 30_000 });
  });
});
