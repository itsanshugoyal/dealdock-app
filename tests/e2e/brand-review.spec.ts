import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fictional demo data only. Brand review (flag brandReview) is off by default; the demo's
// Settings › Previews turns it on in this browser, as the API's flag would. The brand's page
// is opened in the same tab, so it reads the same demo session.
test.describe("brand review in the demo", () => {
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
  /** Make a link for the expo's reels and return the brand's page address, from the message to send. */
  async function makeLink(page: Page, button: string) {
    await page.goto("/deals/deal-expo");
    await page.getByRole("button", { name: new RegExp(`^${button}: 2 reels`) }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Link to the draft").fill("https://drive.example/expo-reels-v1");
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
    await expect(page.getByText("2 reels", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Get approval/ })).toHaveCount(0);
  });

  test("a brand asks for changes, then approves the new draft, without signing in", async ({ page }) => {
    test.setTimeout(120_000);
    await previews(page, { dealsWorkspace: true, brandReview: true });
    const first = await makeLink(page, "Get approval");
    await expect(page.getByText(/Approval link sent/)).toBeVisible();

    // The brand's page: the draft, their brief, and two answers.
    await page.goto(first);
    await expect(page.getByRole("heading", { level: 1, name: "2 reels" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Open the draft" })).toHaveAttribute("href", "https://drive.example/expo-reels-v1");
    await expect(page.getByText("Code DIYA15")).toBeVisible();
    await noAxeViolations(page);
    await noOverflow(page);
    await page.getByRole("button", { name: "Ask for changes" }).click();
    await page.getByRole("button", { name: "Send change request" }).click();
    await expect(page.getByText("Say what to change, so they can fix it.")).toBeVisible();
    await page.getByLabel("What should change?").fill("Show the race-day kit in the first 3 seconds");
    await page.getByRole("button", { name: "Send change request" }).click();
    await expect(page.getByRole("heading", { name: "Change request sent." })).toBeVisible();

    // Back with the creator: the request is on the deliverable, which is back to make.
    await page.goto("/deals/deal-expo");
    await expect(page.getByText("“Show the race-day kit in the first 3 seconds”")).toBeVisible();
    await expect(page.getByText("To make", { exact: true }).first()).toBeVisible();
    const second = await makeLink(page, "Send the new draft");
    expect(second).not.toBe(first);

    // The answered link stays answered (it can't be answered again); the new one is draft 2, and the brand approves it.
    await page.goto(first);
    await expect(page.getByRole("heading", { name: "Change request sent." })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await page.goto(second);
    await expect(page.getByText(/draft 2/)).toBeVisible({ timeout: 30_000 });
    await page.getByLabel("Your name (optional)").fill("Meera");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("heading", { name: "Approved. Thank you!" })).toBeVisible();

    await page.goto("/deals/deal-expo");
    await expect(page.getByText(/Meera approved draft 2/)).toBeVisible();
    await expect(page.getByText("Ready to post", { exact: true }).first()).toBeVisible();
    await noAxeViolations(page);

    // Today has the answer until the reels are posted.
    await page.goto("/");
    const answers = page.locator("#brand-answers");
    await expect(answers.getByRole("heading", { name: /Brands answered/ })).toBeVisible({ timeout: 30_000 });
    await expect(answers.getByRole("link", { name: /Meera approved the 2 reels/ })).toHaveAttribute("href", "/deals/deal-expo");
    await noOverflow(page);
  });
});
