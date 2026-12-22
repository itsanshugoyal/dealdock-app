import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Studio's Workbench (docs/redesign/2026-12-19-studio/v2-1-workbench.png): what Docky
// knows on the left, a real message and the reply it would write in the middle, Docky's questions on the right.
// Below 1280 px the three panes are three tabs.
test.describe("Studio's Workbench", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  test("tries a reply on a real message and numbers what Docky used", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/voice");
    await expect(page.getByRole("heading", { name: "Your voice", level: 1 })).toBeVisible();
    // A message from this creator's inbox is picked already: one Docky has drafted for, still waiting.
    await expect(page.getByRole("button", { name: /^Message to try/ })).toBeVisible();
    await page.getByRole("button", { name: "Write a reply in my voice" }).click();
    await expect(page.getByText(/^Docky's draft · /)).toBeVisible();
    await expect(page.getByRole("heading", { name: "What Docky used" })).toBeVisible();
    // Nothing here sends: no Approve, no Send.
    await expect(page.getByRole("button", { name: /Approve|^Send/ })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  });

  test("a number in the draft lights the fact it came from", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/voice");
    // A message the creator answers themselves is never the one picked first: its draft is only their holding line.
    await expect(page.getByRole("button", { name: /^Message to try/ })).toContainText("Kesar & Clay");
    await page.getByRole("button", { name: "Write a reply in my voice" }).click();
    const greeting = page.getByRole("button", { name: /^Fact 1, Greeting: Opens with “Heyy”/ });
    await expect(greeting).toHaveAttribute("aria-pressed", "false");
    await greeting.click();
    await expect(greeting).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^Fact \d, Offer: .*held back$/ })).toBeVisible();
    // The draft reads as it would be sent: the numbers are beside the words, not in them.
    await expect(page.getByRole("listitem").filter({ hasText: "Opens with “Heyy”" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  });

  test("Docky's questions sit beside the reply; a part of what he knows opens in their place", async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/voice");
    const studio = page.getByRole("radiogroup", { name: "Studio" });
    if (isMobile) await studio.getByRole("radio", { name: /Needs you/ }).click();
    const needs = page.locator("section[aria-labelledby=needs-title]");
    // Tiffin Theory asked a workshop fee Docky doesn't know: the row opens the conversation.
    await expect(needs.getByRole("link", { name: /Tiffin Theory asked your price/ })).toHaveAttribute("href", "/thread/t-tiffin");
    if (isMobile) await studio.getByRole("radio", { name: "Knows" }).click();
    await page.getByRole("navigation", { name: "What Docky knows" }).getByRole("button", { name: /^Rules/ }).click();
    await expect(page.getByRole("heading", { name: "What drafts always follow" })).toBeVisible();
    await page.getByRole("button", { name: "Back to Docky's questions" }).click();
    await expect(page.getByRole("heading", { name: "What drafts always follow" })).toHaveCount(0);
    // Old links still land: /voice#learning opens Learning in the pane.
    await page.goto("/voice#learning");
    await expect(page.getByRole("heading", { name: "Learning" })).toBeVisible();
  });
});
