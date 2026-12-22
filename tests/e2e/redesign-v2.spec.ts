import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Redesign v2's three flags are off by default; the demo's
// Settings › Previews (localStorage) turns them on in this browser, as the API's flags would.
test.describe("redesign v2 in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("with the flags off, Deals and About you don't exist", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" }).first();
    await expect(nav.getByRole("link", { name: "Today" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Deals", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "About you", exact: true })).toHaveCount(0);
    await page.goto("/deals");
    await expect(page.getByRole("heading", { name: "This page isn't here." })).toBeVisible();
    await page.goto("/about-you");
    await expect(page.getByRole("heading", { name: "This page isn't here." })).toBeVisible();
    await page.goto("/thread/t-kesar");
    await expect(page.getByText("Closest on your rate card")).toHaveCount(0);
  });

  test("Docky's read shows what a brand asked for, the closest price and the creator's own rule", async ({ page }, testInfo) => {
    await previews(page, { dealRead: true });
    await page.goto("/thread/t-kesar");
    // Docky's read sits in the timeline under their message (Inbox redesign, 06); it is never pinned. A phone shows it shorter.
    const card = page.getByRole("region", { name: "Docky's read, only you see this" });
    await expect(card).toContainText("could be worth");
    const text = (word: string) => card.getByText(word, { exact: true }).locator("visible=true");
    await expect(text("They want")).toBeVisible();
    await expect(text("Your reply asks")).toBeVisible();
    // A phone says it in one line ("Closest · …"); a desk has the column.
    await expect(text(testInfo.project.name === "mobile" ? "Closest" : "Closest on your rate card")).toBeVisible();
    // Kesar & Clay hasn't had a reply yet and the pinned rule says never to quote first: the draft keeps the rule, and the card offers to quote anyway.
    if (testInfo.project.name !== "mobile") await expect(page.getByText(/^Kept your rule: never quote prices/)).toHaveCount(1);
    await expect(card.getByRole("button", { name: "Quote anyway" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Use in reply" })).toHaveCount(0);
    // The composer says the row's next step in words.
    await expect(page.getByText("Docky suggests: ask for the brief", { exact: true })).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    // Folding leaves one line; opening it again brings the columns back.
    await card.getByRole("button", { name: "Fold Docky's read" }).click();
    const folded = page.locator('[data-read="folded"]');
    await expect(folded).toBeVisible();
    await expect(card.getByText("They want", { exact: true })).toHaveCount(0);
    await folded.click();
    await expect(text("They want")).toBeVisible();
  });

  test("each inbox row carries Docky's next step, more specific with Docky's read on", async ({ page }) => {
    await page.goto("/inbox");
    const step = (id: string) => page.locator(`[data-thread-row="${id}"] [data-next-step]`).first();
    // Without the read: a draft to review, a deal that looks closed, a creator whose Instagram needs reconnecting.
    await expect(step("t-kesar")).toHaveAttribute("data-next-step", "review_draft");
    await expect(step("t-kesar")).toHaveText("Next: Review draft");
    await expect(step("t-brightleaf")).toHaveText("Next: Record the deal");
    await expect(step("t-ferns")).toHaveText("Next: Reconnect first");
    // In Check, a likely scam says to check it before anything else; an unsure label, to check the label.
    await page.goto("/inbox?view=check");
    await expect(step("r-scam")).toHaveAttribute("data-next-step", "check_scam");
    await expect(step("r-nisha")).toHaveText("Next: Check the label");
    // The conversation's composer has no step to add for a plain draft.
    await page.goto("/thread/t-kesar");
    await expect(page.getByRole("region", { name: "Draft reply" }).getByText("Draft reply", { exact: true })).toBeVisible();

    await previews(page, { dealRead: true });
    await page.goto("/inbox");
    // With the read on, a brand that hasn't said enough gets "Ask for the brief" instead of "Review draft".
    await expect(step("t-kesar")).toHaveAttribute("data-next-step", "ask_brief");
    await expect(step("t-kesar")).toHaveText("Next: Ask for the brief");
    await noOverflow(page);
    // A likely scam is never read, so its step stays the same.
    await page.goto("/inbox?view=check");
    await expect(step("r-scam")).toHaveAttribute("data-next-step", "check_scam");
  });

  test("Approve & send in the composer is the same undoable approval, by button or Ctrl+Enter", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "Phones slide to send (demo-ux covers a tap sending nothing).");
    await page.goto("/thread/t-kesar");
    const composer = page.getByLabel("Review and edit before sending");
    await expect(composer).toHaveValue(/Thank you for thinking of me/);
    // Edit puts the cursor in the draft; nothing in the tools row is a send button.
    await page.getByRole("button", { name: "Edit draft" }).click();
    await expect(composer).toBeFocused();
    await expect(page.getByRole("group", { name: "Steer the draft" }).getByRole("button", { name: /send/i })).toHaveCount(0);
    // The hint follows focus; a busy development server can take a while to show it.
    await expect(page.getByText(/^Nothing sends without you/)).toBeVisible({ timeout: 20_000 });
    // Ctrl+Enter runs the approval: the undo window starts, and Undo keeps the draft.
    await page.keyboard.press("Control+Enter");
    const sending = page.getByRole("status").filter({ hasText: "Sending to @kesarandclay" });
    await expect(sending).toBeVisible();
    await sending.getByRole("button", { name: "Undo" }).click();
    await expect(sending).toHaveCount(0);
    await expect(composer).toHaveValue(/Thank you for thinking of me/);
    // The button does the same, and once the window passes the reply has gone.
    await page.getByRole("button", { name: /^Approve & send/ }).click();
    await expect(sending).toBeVisible();
    await expect(page.getByText("Reply sent to @kesarandclay")).toBeVisible({ timeout: 30_000 });
    await noOverflow(page);
  });

  test("Deals lists what needs you and every deal, and a piece moves on", async ({ page }) => {
    test.setTimeout(90_000);
    await previews(page, { dealsWorkspace: true });
    await page.goto("/deals");
    await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: /^Needs you/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^All deals/ })).toBeVisible();
    await expect(page.getByTestId("deal-row").first()).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    await page.goto("/deals/deal-expo");
    await page.getByRole("button", { name: /^Brand approved/ }).first().click();
    await page.getByRole("dialog", { name: /approved\?$/ }).getByRole("button", { name: "Mark approved" }).click();
    await expect(page.getByText(/Ready to post/).first()).toBeVisible();
    await noAxeViolations(page);
  });

  test("About you saves an answer, on a desk and on a phone", async ({ page }) => {
    test.setTimeout(90_000);
    await previews(page, { creatorKnowledge: true });
    await page.goto("/about-you");
    await expect(page.getByRole("heading", { name: "About you", level: 1 })).toBeVisible();
    // Studio's tabs list it on every screen (the desk's rail lights Studio; phones also keep it under You).
    await expect(page.getByRole("navigation", { name: "Studio" }).getByRole("link", { name: "About you", exact: true })).toHaveAttribute("aria-current", "page");
    await noAxeViolations(page);

    await page.locator("#faqs").getByRole("button", { name: "Add" }).click();
    const sheet = page.getByRole("dialog", { name: "Add a question" });
    await sheet.getByLabel("Question").fill("Can you share your media kit?");
    await sheet.getByLabel("Your answer").fill("Sure, here it is: https://diya.example/kit");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator("#faqs").getByText("Can you share your media kit?")).toBeVisible();
    await expect(page.getByText(/1 of 6 filled/)).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    await noAxeViolations(page);
  });
});
