import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fictional demo data only: deals are recorded, drafted and paid in the browser, never against the real API.
test.describe("deals in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("an unpaid deal is owed on Today and in Revenue until it's marked paid", async ({ page }) => {
    test.setTimeout(120_000); // Several full axe scans can be slow on a development build.
    await page.goto("/thread/t-kesar");
    await page.getByRole("button", { name: "Record deal", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Record a deal" });
    await sheet.getByRole("button", { name: "Fill from conversation" }).click();
    await expect(sheet.getByText(/Docky filled \d+ fields? from the chat\./)).toBeVisible();
    await expect(sheet.getByText(/^Not in the chat: the fee/)).toBeVisible();
    await expect(sheet.getByLabel("What", { exact: true })).toHaveValue("2 reels + 3 stories");
    await expect(sheet.getByRole("switch", { name: "Already paid?" })).toHaveAttribute("aria-checked", "false");
    await expect(sheet.getByLabel("Payment due, optional")).toBeVisible();
    await sheet.getByLabel("Amount (₹)").fill("120000");
    await noAxeViolations(page);
    await sheet.getByRole("button", { name: "Save deal" }).click();
    await expect(sheet).toBeHidden();

    const card = page.getByRole("article", { name: "2 reels + 3 stories" });
    await expect(card.getByText("Agreed", { exact: true })).toBeVisible();
    await expect(card.getByText("₹1,20,000")).toBeVisible();
    // One next step on the card; the rest wait in its menu.
    await expect(card.getByRole("button", { name: "Send terms recap" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Mark paid" })).toHaveCount(0);
    // "2 reels + 3 stories" is five pieces, each with its own row: ticking one moves the card on to the next.
    await card.getByRole("button", { name: "Mark Reel 1 done" }).click();
    await expect(card.getByRole("button", { name: "Mark Reel 2 done" })).toBeVisible();
    await expect(page.getByText("This conversation is closed.")).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    await page.goto("/");
    const today = page.locator("#deals");
    const row = today.getByRole("link", { name: /Kesar & Clay/ });
    await expect(row).toContainText("₹1.2L");
    await expect(row).toContainText("Reel 2 to deliver");
    await expect(today.getByRole("link", { name: /TeaLeaf/ })).toContainText("Overdue 6 days · Remind");
    await noOverflow(page);

    await page.goto("/ledger");
    // Revenue names the deal by the brand, as Today and the deal page do. Not invoiced yet, so Mark paid waits in ⋯.
    const kesar = page.getByTestId("owed-row").filter({ hasText: "Kesar & Clay" });
    await expect(kesar).toBeVisible();
    await kesar.getByRole("button", { name: "More for Kesar & Clay" }).click();
    await page.getByRole("menuitem", { name: "Mark paid… without an invoice" }).click();
    const paid = page.getByRole("dialog", { name: "Mark paid" });
    const received = paid.getByLabel("Received (₹)");
    await expect(received).toHaveValue("120000");
    await paid.getByText("Received less than this?").click();
    await paid.getByLabel(/^Tax withheld \(TDS\)/).fill("12000");
    await expect(received).toHaveValue("108000");
    await expect(paid.getByText("Adds ₹1,20,000 to your revenue.")).toBeVisible();
    await paid.getByRole("button", { name: "Mark paid", exact: true }).click();
    await expect(paid).toBeHidden();
    await expect(kesar).toHaveCount(0);
    await page.getByRole("tab", { name: /^Sales/ }).click();
    const sale = page.getByTestId("sale-row").filter({ hasText: "Kesar & Clay" });
    await expect(sale).toContainText("₹1,20,000");
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("an overdue deal's Remind puts a payment reminder in the composer", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/ledger");
    const tea = page.getByTestId("owed-row").filter({ hasText: "TeaLeaf" });
    await expect(tea).toContainText(/\d+ days? late/);
    // Remind drafts the reminder in TeaLeaf's conversation; nothing sends from Revenue.
    await tea.getByRole("button", { name: /^Remind: TeaLeaf/ }).click();
    const remind = page.getByRole("dialog", { name: "Remind TeaLeaf" });
    await expect(remind.getByRole("radiogroup", { name: "Tone" })).toBeVisible();
    await remind.getByRole("button", { name: "Draft in conversation" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /TeaLeaf/ })).toBeVisible();
    // The reminder is drafted once; the address drops ?remind= so a reload doesn't write another.
    await expect.poll(() => new URL(page.url()).searchParams.has("remind")).toBe(false);
    await expect(page.getByText("Payment reminder", { exact: true })).toBeVisible();
    // TeaLeaf wrote 14 minutes ago (the Inbox's looks-paid case), so its reply window is open: the reminder waits in the composer for approval.
    const reminder = page.getByLabel("Review and edit before sending");
    // It chases what is still due: the open invoice, GST included.
    await expect(reminder).toHaveValue(/₹70,800 for Winter blend reel \+ 2 stories/);
    await expect(page.getByRole("button", { name: "Approve & send" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Copy and open Instagram" })).toHaveCount(0);
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("the Deals home: four figures, what needs you, and the deals as a list, a board and a calendar", async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true, brandReview: true, postDetection: true, paymentDetection: true }));
    await page.goto("/deals");
    await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel("Your deals in four figures")).toContainText("Owed to you");
    await expect(page.getByTestId("figure-owed")).toContainText("late");
    await expect(page.getByRole("region", { name: /^Needs you/ })).toContainText("days late");
    await expect(page.getByTestId("docky-home")).toBeVisible();
    // A phone leaves "Coming up" to the calendar's agenda.
    if (test.info().project.name !== "mobile") await expect(page.getByRole("region", { name: "Coming up" })).toBeVisible();

    // The list: the whole row opens the deal; its button does its own action.
    const expo = page.getByTestId("deal-row").filter({ hasText: "Pune Run Expo" });
    await expect(expo.getByTestId("deal-pill")).toHaveText("With the brand");
    await expect(expo.getByRole("button", { name: "Copy review link" })).toBeVisible();
    await page.getByLabel("Find a deal").fill("tealeaf");
    await expect(page.getByTestId("deal-row")).toHaveCount(1);
    await page.getByLabel("Find a deal").fill("nothing matches this");
    await expect(page.getByText(/No deals match/)).toBeVisible();
    await page.getByLabel("Find a deal").fill("");
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("radio", { name: "Payment late" }).click();
    await expect(page.getByTestId("deal-row")).toHaveCount(1);
    await page.getByRole("button", { name: "Clear all" }).click();
    await noAxeViolations(page);
    await noOverflow(page);
    await expo.getByRole("link", { name: /^Open Pune Run Expo/ }).click({ position: { x: 5, y: 5 } });
    await expect(page).toHaveURL(/\/deals\/deal-expo/);
    await page.goBack();

    // The board: pieces by where they are; a card moves from its menu, and the move asks for what it needs.
    await page.getByRole("button", { name: "Board" }).click();
    await expect(page).toHaveURL(/view=board/);
    const brand = page.getByRole("region", { name: /^With the brand, / });
    await expect(brand.getByTestId("board-card")).toHaveCount(1);
    await expect(page.getByText("Drag a card to move a piece")).toBeVisible();
    await noAxeViolations(page);
    await brand.getByRole("button", { name: /^Move Reel 2/ }).click();
    await page.getByRole("menuitem", { name: "Move to Ready to post" }).click();
    const approved = page.getByRole("dialog", { name: /approved\?$/ });
    await approved.getByRole("button", { name: "Mark approved" }).click();
    await expect(page.getByRole("region", { name: /^Ready to post, 1/ }).getByTestId("board-card")).toHaveCount(1);
    await page.getByRole("button", { name: "Show paid" }).or(page.getByRole("button", { name: "Hide paid" })).first().click();
    await page.getByRole("button", { name: "Deals", exact: true }).click();
    await expect(page.getByRole("region", { name: /^Waiting|^To make|^Ready to post/ }).first()).toBeVisible();

    // The calendar: a month of dates; a day opens its dates with the same one-tap actions.
    await page.getByRole("button", { name: "Calendar" }).click();
    await expect(page).toHaveURL(/view=calendar/);
    // A phone shows the month as an agenda, a list of its dates; a desk shows the grid, and a day opens its dates.
    const phone = test.info().project.name === "mobile";
    const dates = phone ? page.getByRole("list", { name: /, as an agenda$/ }) : page.getByTestId("calendar-grid");
    await expect(dates).toBeVisible();
    await page.getByRole("button", { name: /^Posts/ }).click();
    await page.getByRole("button", { name: /^Posts/ }).click();
    if (!phone) {
      const day = page.getByRole("button", { name: /dates?(, today)?$/ }).filter({ hasText: "" }).nth(20);
      await day.click();
      await expect(page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Close" }) }).first()).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.getByRole("button", { name: "Week" }).click();
    await expect(dates).toBeVisible();
    await noAxeViolations(page);
    await noOverflow(page);
  });

  test("a terms recap lands in the composer for approval", async ({ page }) => {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true }));
    await page.goto("/thread/t-founders");
    // One deal, one place: the strip carries it, so the old card isn't repeated in the timeline.
    await expect(page.getByTestId("deal-strip")).toContainText("Founder fitness session");
    await expect(page.getByRole("article", { name: "Founder fitness session" })).toHaveCount(0);
    await page.getByRole("button", { name: /More actions for/ }).click();
    await page.getByRole("menuitem", { name: "Draft a terms recap" }).click();
    await expect(page.getByText("Terms recap", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Review and edit before sending")).toHaveValue(/Founder fitness session: ₹50,000[\s\S]*50% advance/);
    // Approval stays with the creator: nothing has been sent.
    await expect(page.getByRole("button", { name: "Approve & send" })).toBeVisible();
    await expect(page.getByText("Sent with DealDock")).toHaveCount(1);
    await noOverflow(page);
  });

  test("asking for payment moves the deal on and offers the agreed due date", async ({ page }) => {
    await page.goto("/thread/t-founders");
    const card = page.getByRole("article", { name: "Founder fitness session" });
    await card.getByRole("button", { name: "More for Founder fitness session" }).click();
    for (const item of ["Ask for payment", "Mark paid", "Edit deal", "Cancel deal", "Delete deal"]) await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
    await page.getByRole("menuitem", { name: "Ask for payment" }).click();
    const sheet = page.getByRole("dialog", { name: "Ask for payment" });
    await expect(sheet.getByText("You agreed on payment within 15 days.")).toBeVisible();
    await expect(sheet.getByLabel("Payment due, optional")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await sheet.getByRole("button", { name: "Mark payment requested" }).click();
    await expect(sheet).toBeHidden();
    await expect(card.getByText("Payment requested", { exact: true })).toBeVisible();
    await expect(card.getByRole("button", { name: "Mark paid" })).toBeVisible();
  });

  test("the Expo deal page: with the brand, two next steps, and a part payment keeps the invoice open", async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true, brandReview: true }));
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("deal-pill").first()).toHaveText("With the brand");
    await expect(page.getByTestId("next-up-row")).toHaveCount(2);

    // ₹30,000 of the ₹66,080 balance arrives: the invoice stays open for the rest, and the sums say so.
    const row = page.getByTestId("invoice-row").filter({ hasText: "DM-2026-27-003" });
    await row.getByRole("button", { name: "More actions for DM-2026-27-003" }).click();
    await page.getByRole("menuitem", { name: "Mark paid…" }).click();
    const dialog = page.getByRole("dialog", { name: /^Mark ₹66,080 paid\?/ });
    await dialog.getByLabel(/^Reached your bank/).fill("30000");
    await dialog.getByRole("button", { name: "Save ₹30,000" }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText("₹36,080 still owed");
    await noOverflow(page);
    await noAxeViolations(page);
  });

  // Task 20 and 21: the deal page on a phone, and the keyboard.
  async function dealsOn(page: Page, extra: Record<string, boolean> = {}) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true, brandReview: true, postDetection: true, paymentDetection: true, ...extra }));
  }

  test("a deal on a 360 px phone: one column in the guide's order, Docky in one line, a bar for the piece's action", async ({ page }) => {
    test.setTimeout(150_000);
    await dealsOn(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    await noOverflow(page);

    // Docky is one line with a Review button; the finding opens as a bottom sheet.
    const docky = page.getByTestId("docky-noticed");
    await expect(docky).toContainText("Docky noticed");
    expect((await docky.boundingBox())!.height).toBeLessThan(90);
    // Deal card, Docky, Next up, Pieces, Money, What was agreed, Details, History: top to bottom.
    const tops: number[] = [];
    for (const locator of [page.getByTestId("fact-money"), docky, page.locator("#next-up"), page.locator("#pieces"), page.locator("#money"), page.locator("#terms"), page.getByTestId("details-card"), page.getByTestId("history-card")]) {
      tops.push(await locator.evaluate((node) => node.getBoundingClientRect().top + window.scrollY));
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    await docky.getByRole("button", { name: /Review/ }).click();
    const sheet = page.getByRole("dialog", { name: "Docky noticed" });
    await expect(sheet.getByRole("button", { name: /^Mark paid/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    // A piece's tabs are a segmented control that fits; its main action sits above the tab bar while it is on screen.
    await page.locator("#pieces").scrollIntoViewIfNeeded();
    await expect(page.getByRole("tab", { name: /Brand review/ })).toBeVisible();
    const tabs = await page.getByRole("tablist").boundingBox();
    expect(tabs!.x + tabs!.width).toBeLessThanOrEqual(360);
    const bar = page.getByTestId("piece-action-bar");
    await expect(bar.getByRole("button", { name: "Copy review link" })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Brand approved" })).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("the piece switcher and its tabs use the arrow keys, and Esc closes a sheet", async ({ page }) => {
    test.setTimeout(120_000);
    await dealsOn(page);
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    const switcher = page.getByRole("group", { name: "Pieces" });
    const [first, second] = [switcher.getByRole("button", { name: /^Stage session/ }), switcher.getByRole("button", { name: /^Reel 1/ })];
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await first.press("ArrowRight");
    await expect(second).toBeFocused();
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/piece=/);
    await second.press("ArrowLeft");
    await expect(first).toHaveAttribute("aria-pressed", "true");

    await switcher.getByRole("button", { name: /^Reel 2/ }).click();
    const tablist = page.getByRole("tablist", { name: /Reel 2 tabs/ });
    const review = tablist.getByRole("tab", { name: /Brand review/ });
    await review.focus();
    await review.press("ArrowRight");
    await expect(tablist.getByRole("tab", { name: /Before you post/ })).toHaveAttribute("aria-selected", "true");
    await noAxeViolations(page);

    // A sheet traps focus and Esc closes it, returning to the button that opened it.
    await page.getByRole("button", { name: "Ask Riya" }).click();
    const ask = page.getByRole("dialog", { name: /Ask Riya/ });
    await expect(ask).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ask).toBeHidden();
    await expect(page.getByRole("button", { name: "Ask Riya" })).toBeFocused();
  });

  // Task 22: every flag, in both states. (The invoices flag defaults on and the demo's previews can only switch flags on, so
  // its off state is covered by the unit tests of nextUp, the history filters and the invoice routes.)
  test("with dealsWorkspace off, the Deals pages are not there", async ({ page }) => {
    await page.goto("/deals");
    await expect(page.getByRole("heading", { level: 1, name: "This page isn't here." })).toBeVisible({ timeout: 30_000 });
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: "This page isn't here." })).toBeVisible({ timeout: 30_000 });
  });

  test("with brandReview off a deal has no Brand review tab and no review rows; the board keeps With the brand", async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true }));
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("tab", { name: /Brand review/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Copy review link|Share for review|Share v\d/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Brand approved" }).first()).toBeVisible();
    await page.goto("/deals?view=board");
    await expect(page.getByRole("region", { name: /^With the brand, / })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: /Copy review link|Share for review/ })).toHaveCount(0);
  });

  test("with postDetection and paymentDetection off a deal has no Docky card, no Looks paid and no Docky history", async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify({ dealsWorkspace: true }));
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("docky-noticed")).toHaveCount(0);
    await expect(page.getByText("Looks paid")).toHaveCount(0);
    await expect(page.getByTestId("history-card").getByText("Docky", { exact: true })).toHaveCount(0);
    await page.goto("/deals");
    await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("looks paid")).toHaveCount(0);
    await expect(page.getByText(/A post looks like/)).toHaveCount(0);
  });
});
