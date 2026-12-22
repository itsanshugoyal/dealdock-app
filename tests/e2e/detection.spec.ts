import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Posts from Instagram (flag postDetection) and payments from
// messages (flag paymentDetection) are off by default; the demo's Settings › Previews turns
// them on in this browser, as the API's flags would. Every answer is the creator's: a yes sets
// a deliverable live or opens the usual Mark paid sheet, and nothing is sent.
test.describe("posts and payments Docky noticed, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  /** On a phone Docky's card on a deal is one line, and Review opens the finding in a sheet; a desk shows it in the card. */
  async function reviewFinding(page: Page) {
    if (test.info().project.name === "mobile") await page.getByTestId("docky-noticed").getByRole("button", { name: /^Docky noticed \d/ }).click();
  }
  const thisWeek = (page: Page) => page.getByRole("heading", { name: "This week", exact: true });
  /** One of Docky's finds on Today, by kind; See all shows any past the first three. */
  async function find(page: Page, kind: string) {
    const finds = page.locator("#finds");
    await expect(finds.getByRole("heading", { name: /things? I found/ })).toBeVisible({ timeout: 30_000 });
    const seeAll = finds.getByRole("button", { name: "See all" });
    if (await seeAll.count()) await seeAll.click();
    return finds.locator(`[data-find="${kind}"]`);
  }
  /**
   * Today's finds (guide 06 · A): one find open in the peach card, the others as lines. Opens the find of this kind
   * (and with this text) from its line when another one is open, and returns the open card.
   */
  async function openFind(page: Page, kind: string, text: string | RegExp) {
    const finds = page.locator("#finds");
    await expect(finds.getByRole("heading", { name: /things? I found/ })).toBeVisible({ timeout: 30_000 });
    const open = finds.locator(`article[data-find="${kind}"]`).filter({ hasText: text });
    if (!(await open.count())) {
      const seeAll = finds.getByRole("button", { name: /^See all/ });
      if ((await seeAll.count()) && (await seeAll.getAttribute("aria-expanded")) === "false") await seeAll.click();
      await finds.locator(`li[data-find="${kind}"]`).filter({ hasText: text }).getByRole("button", { name: /^Open: / }).click();
    }
    await expect(open).toBeVisible();
    return open;
  }

  test("with the flags off, Today and the deal ask nothing", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.goto("/");
    await expect(thisWeek(page)).toBeVisible({ timeout: 30_000 });
    await expect(await find(page, "post")).toHaveCount(0);
    await expect(await find(page, "payment")).toHaveCount(0);
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: "Pune Run Expo" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("docky-noticed")).toHaveCount(0);
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toHaveCount(0);
    await expect(page.getByText("Looks paid")).toHaveCount(0);
  });

  test("a yes on Today sets the reels live and ticks what the caption shows", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, postDetection: true });
    await page.goto("/");
    const posts = await openFind(page, "post", "Is this Reel 2 for Pune Run Expo?");
    // The open find quotes the caption and shows exactly what a yes changes; nothing changes before it.
    await expect(posts.locator("dl")).toBeVisible();
    await expect(posts.getByRole("link", { name: /^View post on Instagram/ })).toHaveAttribute("href", "https://www.instagram.com/reel/DEMOEXPO1/");
    await noAxeViolations(page);
    await noOverflow(page);
    await posts.getByRole("button", { name: /^Yes, it's live: Reel 2/ }).click();
    await expect(page.getByText(/Reel 2: live\. Ticked from the caption: .*the code/)).toBeVisible();
    await expect(posts).toHaveCount(0);

    await page.goto("/deals/deal-expo");
    await expect(page.getByText("3 of 3 done", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Pieces" }).getByRole("button", { name: /^Reel 2/ }).click();
    await page.getByRole("tab", { name: /Before you post/ }).click();
    for (const item of [/^Accounts tagged in the post/, /^Code in the caption/, /^Campaign hashtags in the caption/, /^#ad or #collab at the start of the caption/]) {
      await expect(page.getByRole("checkbox", { name: item })).toBeChecked();
    }
    await expect(page.getByRole("checkbox", { name: /^Talking points covered/ })).not.toBeChecked();
  });

  test("Not this on the deal page forgets the post, and Undo brings it back", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, postDetection: true });
    await page.goto("/deals/deal-expo");
    const docky = page.getByTestId("docky-noticed");
    await expect(docky).toContainText("A post looks like Reel 2", { timeout: 30_000 });
    await noAxeViolations(page);
    await reviewFinding(page);
    await docky.getByRole("button", { name: /^Not this post: Reel 2/ }).click();
    await expect(page.getByText("Docky won't ask about this post again")).toBeVisible();
    await expect(docky).toContainText("All caught up");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(docky).toContainText("A post looks like Reel 2");
    await reviewFinding(page);
    await docky.getByRole("button", { name: /^Not this post: Reel 2/ }).click();
    await expect(docky).toContainText("All caught up");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Pune Run Expo" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("docky-noticed")).toContainText("All caught up");
    await expect(page.getByText("Docky spotted a post that looks like this one.")).toHaveCount(0);
  });

  test("a bank alert on Today opens Mark invoice paid for the balance", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, paymentDetection: true });
    await page.goto("/");
    const paid = await openFind(page, "payment", "₹66,080 from Pune Run Expo looks paid");
    // Money moves: the change is shown in green before anything is applied.
    await expect(paid.locator("dl")).toContainText("Marks paid");
    // Revenue counts the fee only: ₹66,080 with GST is a ₹56,000 fee.
    await expect(paid.locator("dl")).toContainText("the ₹56,000 fee");
    await noAxeViolations(page);
    await noOverflow(page);
    await paid.getByRole("button", { name: "Mark paid: Pune Run Expo" }).click();
    const sheet = page.getByRole("dialog", { name: /^Mark ₹66,080 paid\?/ });
    await expect(sheet.getByLabel(/^Reached your bank/)).toHaveValue("60480");
    await expect(sheet.getByLabel(/^TDS they held/)).toHaveValue("5600");
    await sheet.getByRole("button", { name: "Mark paid", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(paid).toHaveCount(0);
  });

  test("Not a payment on the deal page forgets the message, and Undo brings it back", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, paymentDetection: true });
    await page.goto("/deals/deal-expo");
    const docky = page.getByTestId("docky-noticed");
    await expect(docky).toContainText("₹60,480 looks paid", { timeout: 30_000 });
    await reviewFinding(page);
    await expect(docky).toContainText("₹60,480 + 10% TDS (₹5,600) = invoice DM-2026-27-003");
    await docky.getByRole("button", { name: "Not a payment: Pune Run Expo" }).click();
    const ask = page.getByRole("dialog", { name: "Not a payment" });
    await ask.getByRole("button", { name: "Not a payment" }).click();
    await expect(docky).toContainText("All caught up");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(docky).toContainText("₹60,480 looks paid");
    await reviewFinding(page);
    await docky.getByRole("button", { name: "Not a payment: Pune Run Expo" }).click();
    await page.getByRole("dialog", { name: "Not a payment" }).getByRole("button", { name: "Not a payment" }).click();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Pune Run Expo" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("docky-noticed")).toContainText("All caught up");
    await expect(page.getByText("Looks paid")).toHaveCount(0);
  });

  test("Mark paid from Docky's card opens the page's Mark paid with the TDS filled in", async ({ page }) => {
    await previews(page, { dealsWorkspace: true, paymentDetection: true });
    await page.goto("/deals/deal-expo");
    await expect(page.getByTestId("docky-noticed")).toContainText("looks paid", { timeout: 30_000 });
    await reviewFinding(page);
    await page.getByTestId("docky-noticed").getByRole("button", { name: "Mark paid: Pune Run Expo" }).click();
    const dialog = page.getByRole("dialog", { name: /^Mark ₹66,080 paid\?/ });
    await expect(dialog.getByLabel(/^Reached your bank/)).toHaveValue("60480");
    await expect(dialog.getByLabel(/^TDS they held/)).toHaveValue("5600");
    await expect(dialog).toContainText("₹60,480 + ₹5,600 TDS = ₹66,080, the whole invoice");
    await dialog.getByRole("button", { name: "Mark paid", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("docky-noticed")).toContainText("All caught up");
  });

  test("once everything's delivered, Today says the invoice is next", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(thisWeek(page)).toBeVisible({ timeout: 30_000 });
    // The terms say 50% before the session, so Docky already offers the advance invoice.
    const advance = await find(page, "invoice");
    await expect(advance).toContainText("Invoice the 50% advance · The Founders Circle");
    // Today's week lists the session, or first its late outline (the session is on a Saturday, so early in the week it's
    // under "more this week on Deals"); the one-tap step lives on Deals.
    await expect(page.getByRole("region", { name: "This week" }).getByRole("link", { name: /session/i }).first()).toHaveAttribute("href", /\/deals\/deal-founders/);
    await page.goto("/deals/deal-founders");
    await page.getByTestId("next-up-row").getByRole("button", { name: "Mark done" }).first().click();
    await page.goto("/");
    const ready = await openFind(page, "invoice", "The Founders Circle");
    await ready.getByRole("button", { name: "Create invoice: The Founders Circle" }).click();
    await expect(page.getByRole("dialog", { name: /invoice/i })).toBeVisible();
    await noOverflow(page);
  });
});
