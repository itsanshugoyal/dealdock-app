import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fictional demo data only. Redesign v2's three flags are off by default; the demo's
// Settings › Previews (localStorage) turns them on in this browser, as the API's flags would.
test.describe("redesign v2 in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(on));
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

  test("Docky's read shows what a brand asked for, the closest price and the creator's own rule", async ({ page }) => {
    await previews(page, { dealRead: true });
    await page.goto("/thread/t-kesar");
    // Narrower than 1380 px the read is Docky's compact note above the messages, its details folded.
    const note = page.locator('aside[aria-label="Docky\'s read, only you see this"]:visible').first();
    await note.scrollIntoViewIfNeeded();
    await note.getByText("Details", { exact: true }).click();
    await expect(note.getByText("What they want")).toBeVisible();
    await expect(note.getByText("Closest on your rate card")).toBeVisible();
    // Kesar & Clay hasn't had a reply yet and the pinned rule says never to quote first: the read says so instead of quoting.
    await expect(note.getByText("Your rule:")).toBeVisible();
    await expect(note.getByRole("button", { name: "Quote anyway" })).toBeVisible();
    await expect(note.getByRole("button", { name: "Use in reply" })).toHaveCount(0);
    await noOverflow(page);
  });

  test("Deals groups work by what it waits on, and a deliverable moves on", async ({ page }) => {
    test.setTimeout(90_000);
    await previews(page, { dealsWorkspace: true });
    await page.goto("/deals");
    await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
    // Deals due this week show there once; the stage groups list the rest.
    await expect(page.getByRole("heading", { name: /^Waiting for payment/ })).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);

    await page.goto("/deals/deal-expo");
    await page.getByRole("button", { name: /^Brand approved/ }).first().click();
    await expect(page.getByText("Ready to post", { exact: true }).first()).toBeVisible();
    await noAxeViolations(page);
  });

  test("About you saves an answer, on a desk and on a phone", async ({ page }) => {
    test.setTimeout(90_000);
    await previews(page, { creatorKnowledge: true });
    await page.goto("/about-you");
    await expect(page.getByRole("heading", { name: "About you", level: 1 })).toBeVisible();
    // Desks list it in the sidebar's Studio; phones keep it under You.
    if ((page.viewportSize()?.width ?? 0) >= 768) await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "About you", exact: true })).toBeVisible();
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
