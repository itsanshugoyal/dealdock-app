import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { openRevenueList, owedMenuItem, owedRow, saleRow } from "./revenue-rows";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only: deals are recorded, drafted and paid in the browser, never against the real API.
test.describe("deals in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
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
    const kesar = owedRow(page, "Kesar & Clay");
    await expect(kesar).toBeVisible();
    await owedMenuItem(page, "Kesar & Clay", "Mark paid… without an invoice");
    // The one Mark paid dialog (Revenue guide 08 · A4): a fee with no invoice is recorded as a sale.
    const paid = page.getByRole("dialog", { name: /^Mark ₹1,20,000 paid\?/ });
    const received = paid.getByLabel(/^Reached your bank/);
    await expect(received).toHaveValue("120000");
    await paid.getByLabel(/^TDS they held/).fill("12000");
    await expect(received).toHaveValue("108000");
    await expect(paid.getByRole("status")).toContainText("₹1,08,000 + ₹12,000 TDS = ₹1,20,000, the whole fee. It's recorded as a sale; no invoice is made.");
    await paid.getByRole("button", { name: "Mark paid", exact: true }).click();
    await expect(paid).toBeHidden();
    await expect(kesar).toHaveCount(0);
    await openRevenueList(page, /^Sales/);
    const sale = saleRow(page, "Kesar & Clay");
    await expect(sale).toContainText("₹1,20,000");
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("an advance without an invoice is recorded and the rest stays owed, then Undo takes it back", async ({ page }) => {
    await page.goto("/thread/t-kesar");
    await page.getByRole("button", { name: "Record deal", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Record a deal" });
    await sheet.getByLabel("What", { exact: true }).fill("2 reels");
    await sheet.getByLabel("Amount (₹)").fill("120000");
    await sheet.getByRole("button", { name: "Save deal" }).click();
    await expect(sheet).toBeHidden();
    await page.goto("/ledger");
    await owedMenuItem(page, "Kesar & Clay", "Mark paid… without an invoice");
    const paid = page.getByRole("dialog", { name: /^Mark ₹1,20,000 paid\?/ });
    await paid.getByLabel(/^Reached your bank/).fill("60000");
    // Part of the fee keeps the deal open unless the person says they paid less on purpose.
    await expect(paid.getByRole("radio", { name: /^Record ₹60,000 and keep ₹60,000 owed/ })).toBeChecked();
    await expect(paid.getByRole("radio", { name: /close the deal/ })).not.toBeChecked();
    await noAxeViolations(page);
    await paid.getByRole("button", { name: "Record ₹60,000", exact: true }).click();
    await expect(paid).toBeHidden();
    const row = owedRow(page, "Kesar & Clay");
    // A phone card says what's left; the table says what arrived.
    const phone = (page.viewportSize()?.width ?? 1280) < 768;
    await expect(row).toContainText(phone ? /₹60,000\s*left/ : "₹60,000 of ₹1,20,000 arrived");
    await noOverflow(page);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Payment removed.", { exact: true })).toBeVisible();
    await expect(row).toContainText("₹1,20,000");
    await expect(row).not.toContainText(phone ? "left" : "arrived");
  });

  test("an overdue deal's Remind puts a payment reminder in the composer", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/ledger");
    const tea = owedRow(page, "TeaLeaf");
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
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true, brandReview: true, postDetection: true, paymentDetection: true })));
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
    await expect(page.getByText(/No deal matches/)).toBeVisible();
    // A brand still in talks is a conversation (guide 04 · C2): the empty state names it and opens it.
    await page.getByLabel("Find a deal").fill("brightleaf");
    await expect(page.getByText(/Brightleaf Ayurveda is still a conversation/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the conversation" })).toHaveAttribute("href", /^\/thread\//);
    await page.getByRole("button", { name: "Clear search" }).last().click();
    await expect(page.getByLabel("Find a deal")).toHaveValue("");
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("radio", { name: "Payment late" }).click();
    await expect(page.getByTestId("deal-row")).toHaveCount(1);
    await page.getByRole("button", { name: "Clear all" }).click();
    await noAxeViolations(page);
    await noOverflow(page);
    await expo.getByRole("link", { name: /^Open Pune Run Expo/ }).click({ position: { x: 5, y: 5 } });
    // Often the first visit to a deal page here: the dev server compiles it then.
    await expect(page).toHaveURL(/\/deals\/deal-expo/, { timeout: 30_000 });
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
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true })));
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
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true, brandReview: true })));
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
    await expect(dialog.getByRole("radio", { name: /^Record ₹30,000 and keep ₹36,080 owed/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Record ₹30,000" }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText("₹36,080 still owed");
    await noOverflow(page);
    await noAxeViolations(page);
  });

  // Task 20 and 21: the deal page on a phone, and the keyboard.
  async function dealsOn(page: Page, extra: Record<string, boolean> = {}) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true, brandReview: true, postDetection: true, paymentDetection: true, ...extra })));
  }

  test("a cancelled deal keeps what happened, asks for nothing and offers a pitch (07 · B12)", async ({ page }) => {
    test.setTimeout(120_000);
    await dealsOn(page);
    await page.goto("/deals/deal-kiwi");
    await expect(page.getByRole("heading", { level: 1, name: "Kiwi Bottles" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("deal-cancelled")).toContainText("“Brand paused the launch and may return in spring.” (only you see this)");
    const next = page.getByTestId("next-up-row");
    await expect(next).toHaveCount(1);
    await expect(next).toContainText("CANCELLED");
    await expect(next).toContainText("Nothing to do on this deal");
    await expect(next.getByRole("button", { name: "Pitch again" })).toBeVisible();
    // The reel that never went live reads "Dropped"; nothing invites sharing a draft or adding a piece.
    await expect(page.getByRole("group", { name: "Pieces" }).getByRole("button", { name: /Dropped · deal cancelled/ })).toBeVisible();
    await expect(page.getByText(/Dropped when the deal was cancelled/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Paste a link" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add a piece" })).toHaveCount(0);
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("cancelling a deal says what happens to its invoice, keeps a private reason, and leaves the deal readable (05 · C4)", async ({ page }) => {
    test.setTimeout(120_000);
    await dealsOn(page);
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "More actions for Pune Run Expo" }).click();
    await page.getByRole("menuitem", { name: "Cancel deal" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel the Pune Run Expo deal?" });
    await expect(dialog).toContainText("What's paid stays paid. Nothing is sent to Pune Run Expo.");
    // Voiding is what happens unless the person says the brand still owes it.
    await expect(dialog.getByRole("radio", { name: /^Void the unpaid invoice/ })).toBeChecked();
    await expect(dialog).toContainText(/DM-\d{4}-\d{2}-\d{3} · ₹66,080 becomes void; its number stays used/);
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await noAxeViolations(page);
    await dialog.getByLabel("Why? (only you see this)").fill("They moved the expo to March");
    await dialog.getByRole("button", { name: "Cancel deal" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Deal cancelled. It's under Cancelled on Deals, with its history.")).toBeVisible();
    await expect(page.getByTestId("deal-cancelled")).toContainText("“They moved the expo to March” (only you see this)");
    await expect(page.getByTestId("next-up-row")).toContainText("Nothing to do on this deal");
  });

  test("a cancelled deal can keep its invoice open, and it stays owed until it's paid", async ({ page }) => {
    test.setTimeout(120_000);
    await dealsOn(page);
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "More actions for Pune Run Expo" }).click();
    await page.getByRole("menuitem", { name: "Cancel deal" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel the Pune Run Expo deal?" });
    await dialog.getByRole("radio", { name: /^Keep it open/ }).check();
    await dialog.getByRole("button", { name: "Cancel deal" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Deal cancelled. Its invoice stays in Owed to you until it's paid.")).toBeVisible();
    await expect(page.getByTestId("deal-cancelled")).toBeVisible();
    const row = page.getByTestId("invoice-row").filter({ hasText: "DM-2026-27-003" });
    await expect(row).not.toContainText("Void");
    await noOverflow(page);
    await noAxeViolations(page);
    // Revenue still asks for it.
    await page.goto("/ledger");
    await expect(owedRow(page, "Pune Run Expo")).toBeVisible();
  });

  test("a deal's own link is copied from its menu", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await dealsOn(page);
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo/ })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "More actions for Pune Run Expo" }).click();
    await page.getByRole("menuitem", { name: "Copy deal link" }).click();
    await expect(page.getByText("Deal link copied. It opens for people in your workspace.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/deals\/deal-expo$/);
  });

  test("an invoice's private link opens it without signing in, and stops when it's turned off", async ({ page, context }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await dealsOn(page, { invoiceLinks: true });
    await page.goto("/deals/deal-expo");
    const row = page.getByTestId("invoice-row").filter({ hasText: "DM-2026-27-003" });
    const more = row.getByRole("button", { name: "More actions for DM-2026-27-003" });
    await expect(more).toBeVisible({ timeout: 30_000 });
    await more.click();
    // Nothing to turn off until there is a link.
    await expect(page.getByRole("menuitem", { name: "Turn off invoice link" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Copy invoice link" }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/invoice\/[\w-]+$/);
    const link = await page.evaluate(() => navigator.clipboard.readText());

    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1, name: "Invoice DM-2026-27-003" })).toBeVisible({ timeout: 30_000 });
    // The brand's page: no app around it, nothing of the creator's other deals.
    await expect(page.getByRole("link", { name: "Inbox" })).toHaveCount(0);
    await noOverflow(page);
    await noAxeViolations(page);

    await page.goto("/deals/deal-expo");
    await more.click();
    await page.getByRole("menuitem", { name: "Turn off invoice link" }).click();
    await expect(page.getByText("Invoice link turned off. The old link no longer opens.")).toBeVisible();
    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1, name: "This invoice isn't available." })).toBeVisible({ timeout: 30_000 });
  });

  test("with invoice links off, nothing offers one", async ({ page }) => {
    await dealsOn(page);
    await page.goto("/deals/deal-expo");
    const row = page.getByTestId("invoice-row").filter({ hasText: "DM-2026-27-003" });
    await row.getByRole("button", { name: "More actions for DM-2026-27-003" }).click({ timeout: 30_000 });
    await expect(page.getByRole("menuitem", { name: "Mark paid…" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /invoice link/ })).toHaveCount(0);
  });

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
    // The switcher puts the piece that needs the brand first and a done one last (guide 06 · 4), so Reel 2 leads and the stage session ends the row.
    const [first, second] = [switcher.getByRole("button", { name: /^Reel 2/ }), switcher.getByRole("button", { name: /^Reel 1/ })];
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
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true })));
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
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealsWorkspace: true })));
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
