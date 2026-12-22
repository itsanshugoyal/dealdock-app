import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Docky's own page (flag dockyPage, 21 Dec): everything he found, drafted or isn't sure of,
// beside what he's watching. He only points; nothing on the page sends a message.
test.describe("Docky's page", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }

  test("with its preview off, the rail's Docky opens his finds on Today and /docky goes there too", async ({ page, isMobile }) => {
    await page.goto("/docky");
    await expect(page).toHaveURL(/\/#finds$/);
    if (!isMobile) await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Docky/ })).toHaveAttribute("href", "/#finds");
  });

  test("with it on, the rail opens his page: what's ready, drafted and to teach, and nothing sends", async ({ page, isMobile }) => {
    await previews(page, { dockyPage: true, paymentDetection: true, postDetection: true, commentLeads: true });
    await page.goto("/");
    if (!isMobile) {
      const docky = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Docky/ });
      await expect(docky).toHaveAttribute("href", "/docky");
      await docky.click();
    } else {
      await page.goto("/docky");
    }
    await expect(page.getByRole("heading", { name: "Docky", level: 1 })).toBeVisible({ timeout: 30_000 });
    const jumps = page.getByRole("navigation", { name: "On this page" });
    await expect(jumps.getByRole("link")).toHaveCount(3);
    for (const title of ["Ready to apply", "Drafted for you", "Teach me", "What I'm watching"]) {
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^(Send|Approve & send)/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  });
});
