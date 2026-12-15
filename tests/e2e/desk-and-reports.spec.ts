import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fictional demo data only. The draft queue (flag draftQueue) and Revenue › Year and tax
// (flag revenueReports) are off by default; the demo's Settings › Previews turns them on in
// this browser, as the API's flags would. Approve & send is the same undoable send as the
// conversation's: nothing leaves the demo.
test.describe("ready drafts, year and tax, deals search, a creator's own price and the creators table, in the demo", () => {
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

  test("with the flags off there is no draft queue and no Year and tax", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /^Needs your reply/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: /^Review \d+ drafts?$/ })).toHaveCount(0);
    await page.goto("/drafts");
    await expect(page.getByRole("heading", { name: "This page isn't here." })).toBeVisible();
    await page.goto("/ledger?view=year");
    await expect(page.getByText(/sales? you confirmed/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("radiogroup", { name: "Revenue view" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Period" })).toHaveCount(0);
  });

  test("Today says what changed since the last visit, once", async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem("seeded")) {
        window.sessionStorage.setItem("seeded", "1");
        window.localStorage.setItem("dealdock.todayVisitedAt", JSON.stringify({ org_demo: Date.now() - 3 * 86_400_000 }));
      }
    });
    await page.goto("/");
    await expect(page.getByText(/Since your last visit: \d+ new money messages?/)).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.getByText(/could be waiting in \d+ conversations?/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Since your last visit/)).toHaveCount(0);
  });

  test("ready drafts: approve one, skip the rest, and Today counts the reply", async ({ page }) => {
    await previews(page, { draftQueue: true });
    await page.goto("/");
    const review = page.getByRole("link", { name: /^Review \d+ drafts?$/ });
    await expect(review).toBeVisible({ timeout: 30_000 });
    const total = Number((await review.innerText()).match(/\d+/)![0]);
    expect(total).toBeGreaterThan(1);
    await review.click();

    await expect(page).toHaveURL(/\/drafts$/);
    await expect(page.getByRole("heading", { name: "Ready drafts", level: 1 })).toBeVisible();
    await expect(page.getByText(`1 of ${total} · nothing sends until you approve it`)).toBeVisible();
    const step = page.locator("#draft-step");
    await expect(step).toHaveText("Monsoon Athletica");
    await expect(step).toBeFocused();
    await expect(page.getByText("Their message", { exact: true })).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    const draft = page.getByLabel("Docky's draft");
    const edit = "Heyy! Love this. Could you share the brief and timeline? Then I'll send my rate card. – D";
    await expect(draft).toHaveValue(/Thank you for thinking of me/);
    await draft.fill(edit);
    // Undo inside the window brings the draft back, with the edit.
    await page.getByRole("button", { name: /^Approve & send/ }).click();
    const sending = page.getByRole("status").filter({ hasText: "Sending to @monsoonathletica" });
    await expect(sending).toBeVisible();
    await expect(page.getByText(`2 of ${total} · nothing sends until you approve it`)).toBeVisible();
    await sending.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText(`1 of ${total} · nothing sends until you approve it`)).toBeVisible();
    await expect(step).toHaveText("Monsoon Athletica");
    await expect(draft).toHaveValue(edit);
    await page.getByRole("button", { name: /^Approve & send/ }).click();
    await expect(sending).toBeVisible();
    await expect(page.getByText(`2 of ${total} · nothing sends until you approve it`)).toBeVisible();
    await expect(step).not.toHaveText("Monsoon Athletica");

    for (let index = 2; index <= total; index += 1) await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page.getByRole("heading", { name: "1 reply sent." })).toBeFocused();
    await expect(page.getByText("Skipped ones are still in your inbox, with their drafts.")).toBeVisible();
    await noAxeViolations(page);

    // After the undo window the reply has gone, so Monsoon Athletica no longer waits on Today.
    await expect(page.getByRole("status").filter({ hasText: "Sending to @monsoonathletica" })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole("link", { name: "Back to Today" }).click();
    await expect(page.getByRole("link", { name: `Review ${total - 1} ${total - 1 === 1 ? "draft" : "drafts"}` })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#needs")).not.toContainText("Monsoon Athletica");
  });

  test("Year and tax: presets, any months, the brand table and the accountant's CSV", async ({ page }) => {
    await previews(page, { revenueReports: true });
    await page.goto("/ledger");
    await page.getByRole("radiogroup", { name: "Revenue view" }).getByRole("radio", { name: "Year and tax" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("view")).toBe("year");
    await expect(page.getByRole("heading", { name: /^Earned · FY \d{4}–\d{2}$/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("tablist", { name: "Month" })).toHaveCount(0);
    const accountant = page.getByRole("region", { name: "For your accountant" });
    await expect(accountant).toContainText("Invoiced, before tax");
    await expect(accountant).toContainText("GST charged on them");
    await expect(accountant).toContainText("TDS brands withheld");
    await noOverflow(page);
    await noAxeViolations(page);

    // The brand table shows ten until asked for the rest.
    const brands = page.getByRole("region", { name: "Revenue by brand" }).getByRole("row");
    const showAll = page.getByRole("button", { name: /^Show all \d+ brands$/ });
    if (await showAll.count()) {
      await expect(brands).toHaveCount(11);
      await showAll.click();
      expect(await brands.count()).toBeGreaterThan(11);
      await page.getByRole("button", { name: "Show the top 10" }).click();
      await expect(brands).toHaveCount(11);
    }

    const period = page.getByRole("group", { name: "Period" });
    await period.getByRole("button", { name: "Q3", exact: true }).click();
    await expect(period.getByRole("button", { name: "Q3", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: /^Earned · Q3 · FY \d{4}–\d{2}$/ })).toBeVisible();
    const from = new URL(page.url()).searchParams.get("from")!;
    const to = new URL(page.url()).searchParams.get("to")!;
    expect(from).toMatch(/^\d{4}-10$/);
    expect(to).toMatch(/^\d{4}-12$/);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export for your accountant" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`dealdock-revenue-${from}-to-${to}.csv`);
    const lines = (await readFile((await download.path())!, "utf8")).trim().split(/\r?\n/);
    expect(lines[0]).toBe("date,month,handle,deal_type,amount_minor,currency,tds_minor,invoice_number,invoice_tax_minor,days_to_pay,note");
    for (const line of lines.slice(1)) {
      const [date, month] = line.split(",");
      expect(month).toMatch(/^\d{4}-(10|11|12)$/);
      // The date is the workspace's day, so it always sits in the month beside it.
      expect(date).toMatch(new RegExp(`^${month}-\\d{2}$`));
    }

    // Any months, two years at most; a backwards range says so and keeps the last good one.
    await period.getByRole("button", { name: "Months…" }).click();
    const year = Number(from.slice(0, 4));
    const fromMonth = page.getByLabel("From", { exact: true });
    const toMonth = page.getByLabel("To", { exact: true });
    await fromMonth.fill(`${year}-01`);
    await toMonth.fill(`${year}-06`);
    await expect.poll(() => new URL(page.url()).searchParams.get("from")).toBe(`${year}-01`);
    await expect.poll(() => new URL(page.url()).searchParams.get("to")).toBe(`${year}-06`);
    await fromMonth.fill(`${year}-09`);
    await expect(page.getByRole("alert").filter({ hasText: "Pick a start before the end, two years at most." })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("from")).toBe(`${year}-01`);

    // Back to months: the usual view returns.
    await page.getByRole("radiogroup", { name: "Revenue view" }).getByRole("radio", { name: "By month" }).click();
    await expect(page.getByRole("tablist", { name: "Month" })).toBeVisible();
  });

  test("Deals: search, the Talking group and what each group adds up to", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.goto("/deals");
    await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible({ timeout: 30_000 });
    const talking = page.locator("#talking");
    await expect(talking.getByRole("heading", { name: /^Talking/ })).toBeVisible();
    await expect(talking).toContainText("Money conversations with no deal recorded yet.");
    await expect(talking).toContainText("Brightleaf Ayurveda");
    // A paid lead is done, not talking.
    await expect(talking).not.toContainText("Sana Qureshi");
    await expect(page.getByText("₹70,800 owed", { exact: true })).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    const search = page.getByRole("searchbox", { name: "Search deals" });
    await search.fill("tealeaf");
    await expect(page.getByRole("heading", { name: "This week" })).toHaveCount(0);
    await expect(page.getByRole("main")).toContainText("@tealeaf.co");
    await expect(page.getByRole("main")).not.toContainText("@glowtonic.in");
    await search.fill("no such brand");
    await expect(page.getByText("No deals match", { exact: false })).toBeVisible();
    await search.fill("");
    await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
  });

  test("a creator's own price replaces the shared one for that creator only", async ({ page }) => {
    await page.goto("/offers");
    await page.getByRole("button", { name: "Set a creator's own price for Reel + 2 stories" }).click();
    const sheet = page.getByRole("dialog", { name: "A creator's price for Reel + 2 stories" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Name")).toHaveValue("Reel + 2 stories");
    await expect(sheet.getByLabel("Creator").locator("option", { hasText: "Shared across every creator" })).toHaveCount(0);
    await noAxeViolations(page);
    await sheet.getByLabel("Creator").selectOption("ig-demo-rohan");
    await sheet.getByLabel("Price from").fill("45000");
    await sheet.getByLabel("Up to").fill("70000");
    await sheet.getByRole("button", { name: "Add offer" }).click();
    await expect(sheet).toHaveCount(0);

    const cards = page.locator("article").filter({ has: page.getByRole("heading", { name: "Reel + 2 stories" }) });
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: "Shared across all creators" })).toContainText("@rohan.cooks has their own price");
    await expect(cards.filter({ hasText: "For @rohan.cooks" })).toContainText("replaces the shared price");

    await page.getByLabel("Offers for").selectOption("ig-demo-rohan");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("₹45K–₹70K");
    await page.getByLabel("Offers for").selectOption("ig-demo-diya");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("₹60K–₹90K");
    await noOverflow(page);
  });

  test("All creators sorts by any column, as a table on a desk and cards on a phone", async ({ page }, testInfo) => {
    await previews(page, { dealsWorkspace: true });
    await page.goto("/roster");
    await expect(page.getByRole("link", { name: "Revenue for @diya.moves" })).toBeVisible({ timeout: 30_000 });
    await noOverflow(page);
    await noAxeViolations(page);
    if (testInfo.project.name === "mobile") {
      const names = page.locator("main ul[aria-labelledby='creators-title'] > li");
      await expect(names.nth(1)).toContainText("@rohan.cooks");
      await page.getByLabel("Sort creators by").selectOption("handle");
      await expect(names.nth(1)).toContainText("@ira.wanders");
      return;
    }
    const table = page.getByRole("region", { name: "Creators" }).getByRole("table");
    const rows = table.getByRole("rowheader");
    await expect(table.getByRole("columnheader", { name: /Possible in DMs/ })).toHaveAttribute("aria-sort", "descending");
    await expect(rows.nth(1)).toContainText("@rohan.cooks");
    await table.getByRole("button", { name: "Creator" }).click();
    await expect(table.getByRole("columnheader", { name: "Creator" })).toHaveAttribute("aria-sort", "ascending");
    await expect(rows.nth(1)).toContainText("@ira.wanders");
    // The same header again reverses it.
    await table.getByRole("button", { name: "Creator" }).click();
    await expect(table.getByRole("columnheader", { name: "Creator" })).toHaveAttribute("aria-sort", "descending");
    await expect(rows.first()).toContainText("@rohan.cooks");
    await table.getByRole("button", { name: "Owed" }).click();
    await expect(rows.first()).toContainText("@diya.moves");
    await expect(table.getByRole("columnheader", { name: "Due this week" })).toBeVisible();
  });
});
