import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Brand review (flag brandReview) is off by default; the demo's
// Settings › Previews turns it on in this browser, as the API's flag would. The brand's page
// is opened in the same tab, so it reads the same demo session.
test.describe("brand review in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noAxeViolations(page: Page) {
    expect((await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  /** The seeded review link for Reel 2, from the deal page: the brand's page address. */
  async function seededLink(page: Page) {
    await page.goto("/deals/deal-expo");
    const url = await page.getByTestId("review-url").getAttribute("data-url", { timeout: 30_000 });
    return new URL(url!).pathname;
  }
  /** Share the next draft from Next up and return the new link's address, from the message to send. */
  async function shareNext(page: Page, button: RegExp) {
    await page.goto("/deals/deal-expo");
    await page.getByRole("button", { name: button }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Link to the draft").fill("https://drive.example/expo-reel2-next");
    await sheet.getByRole("button", { name: "Make approval link" }).click();
    const message = sheet.getByTestId("review-message");
    await expect(message).toContainText("You can approve it or ask for changes here:");
    const href = (await message.textContent())!.match(/https?:\/\/\S+\/approve\/[A-Za-z0-9_-]{32}/)![0];
    await sheet.getByRole("button", { name: "Close" }).first().click();
    return new URL(href).pathname;
  }

  test("with the flag off, deliverables have no approval links", async ({ page }) => {
    await previews(page, { dealsWorkspace: true });
    await page.goto("/deals/deal-expo");
    await expect(page.getByRole("heading", { level: 1, name: /Pune Run Expo|punerunexpo/i })).toBeVisible({ timeout: 30_000 });
    for (const name of [/^Share for review/, /^Copy review link/, /^Copy link/, /^Make approval link/]) await expect(page.getByRole("button", { name })).toHaveCount(0);
    // Approving by hand stays: In chat, on a call or by email.
    await expect(page.getByTestId("review-url")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Brand approved" }).first()).toBeVisible();
  });

  test("a brand asks for changes, then approves the new draft, without signing in", async ({ page }) => {
    test.setTimeout(150_000);
    await previews(page, { dealsWorkspace: true, brandReview: true, dockyPage: true });
    const first = await seededLink(page);

    // The brand's page: the draft, their brief, and two answers.
    await page.goto(first);
    await expect(page.getByRole("heading", { level: 1, name: /Reel 2/ })).toBeVisible({ timeout: 30_000 });
    await noAxeViolations(page);
    await noOverflow(page);
    await page.getByRole("button", { name: "Ask for changes" }).click();
    await page.getByRole("button", { name: "Send change request" }).click();
    await expect(page.getByText("Say what to change, so they can fix it.")).toBeVisible();
    await page.getByLabel("What should change?").fill("Show the race-day kit in the first 3 seconds");
    await page.getByRole("button", { name: "Send change request" }).click();
    await expect(page.getByRole("heading", { name: "Change request sent." })).toBeVisible();

    // Back with the creator: the request is on the piece, and Next up says to share the next version.
    await page.goto("/deals/deal-expo");
    await expect(page.getByText("“Show the race-day kit in the first 3 seconds”").first()).toBeVisible({ timeout: 30_000 });
    const second = await shareNext(page, /^Share v3/);
    expect(second).not.toBe(first);

    // The answered link stays answered (it can't be answered again); the new one is the next draft, and the brand approves it.
    await page.goto(first);
    await expect(page.getByRole("heading", { name: "Change request sent." })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await page.goto(second);
    await expect(page.getByText(/draft 3/)).toBeVisible({ timeout: 30_000 });
    await page.getByLabel("Your name (optional)").fill("Meera");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("heading", { name: "Approved. Thank you!" })).toBeVisible();

    await page.goto("/deals/deal-expo");
    await page.getByRole("group", { name: "Pieces" }).getByRole("button", { name: /^Reel 2/ }).click({ timeout: 30_000 });
    await page.getByRole("tab", { name: /Brand review/ }).click();
    await expect(page.getByText(/Approved by Meera/).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Ready to post", { exact: true }).first()).toBeVisible();
    await noAxeViolations(page);

    // Today lists the answer among Docky's finds until the reel is posted; it opens the deal.
    await page.goto("/");
    const finds = page.locator("#finds");
    await expect(finds.getByRole("heading", { name: /things? I found/ })).toBeVisible({ timeout: 30_000 });
    const seeAll = finds.getByRole("button", { name: "See all" });
    if (await seeAll.count()) await seeAll.click();
    // One find is open at a time (guide 06 · A); the answer opens from its line when another one is open.
    const answer = finds.getByRole("article", { name: /Meera approved Reel 2/ });
    if (!(await answer.count())) await finds.getByRole("button", { name: /^Open: Meera approved Reel 2/ }).click();
    await expect(answer).toContainText("Ready to post");
    await expect(answer.getByRole("link", { name: "Open the deal with Pune Run Expo" })).toHaveAttribute("href", "/deals/deal-expo");
    await noOverflow(page);
    await noAxeViolations(page);
    // Nothing is left to apply, so it can be cleared, with Undo; the approval stays on the deal.
    await answer.getByRole("button", { name: /^Got it: Meera approved Reel 2/ }).click();
    await expect(finds.getByText(/Meera approved Reel 2/)).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(finds.getByText(/Meera approved Reel 2/).first()).toBeVisible();

    // On his page too, and opening the checklist reads it.
    await page.goto("/docky");
    const ready = page.locator("#ready");
    await expect(ready.getByText(/Meera approved Reel 2/).first()).toBeVisible({ timeout: 30_000 });
    const card = ready.getByRole("article", { name: /Meera approved Reel 2/ });
    if (!(await card.count())) await ready.getByRole("button", { name: /^Open: Meera approved Reel 2/ }).click();
    await noAxeViolations(page);
    await card.getByRole("link", { name: /^Open checklist: Meera approved Reel 2/ }).click();
    await expect(page).toHaveURL(/\/deals\/deal-expo\?/, { timeout: 30_000 });
    await page.goto("/docky");
    await expect(page.locator("#ready-title")).toBeVisible({ timeout: 30_000 });
    await expect(ready.getByText(/Meera approved Reel 2/)).toHaveCount(0);
  });
});
