import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. The desk's frame (16 Dec, docs/redesign/2026-12-16-frame-rail-and-top-bar.md):
// the dark labelled rail and the slim top bar with search, from md up; phones keep the tab bar.
test.describe("the app frame", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noAxeViolations(page: Page) {
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
  const rail = (page: Page) => page.getByRole("navigation", { name: "Main" });

  test("no other site can show the app inside a frame", async ({ page }) => {
    for (const path of ["/", "/settings", "/thread/t-monsoon"]) {
      const headers = (await page.goto(path))!.headers();
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    }
  });

  test.describe("on a desk", () => {
    test.skip(({ isMobile }) => isMobile, "The rail and the top bar are for md and up.");

    test("the rail lists each place once, lights the current one and never expands", async ({ page }) => {
      await page.goto("/offers");
      const nav = rail(page);
      for (const name of ["Today", "Revenue", "Studio", "Settings"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
      // The needs-you count is part of Inbox's name; Docky's finds are part of his.
      await expect(nav.getByRole("link", { name: /^Inbox\s?, \d+ need you$/ })).toBeVisible();
      await expect(nav.getByRole("link", { name: /^Docky(\s?, \d+ finds?)?$/ })).toHaveAttribute("href", "/#finds");
      // The demo is a Roster with three creators, so Creators shows; Deals waits for its flag.
      await expect(nav.getByRole("button", { name: "Creators" })).toBeVisible();
      await expect(nav.getByRole("link", { name: "Deals", exact: true })).toHaveCount(0);
      // Studio is lit on Offers, and the top bar says where Offers sits.
      await expect(nav.getByRole("link", { name: "Studio", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(nav.getByRole("link", { name: "Today", exact: true })).not.toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveText(/^Studio\s*Offers$/);

      // A hover tooltip names the place and its shortcut; the rail stays 78px wide.
      const aside = nav.locator("xpath=..");
      expect(Math.round((await aside.boundingBox())!.width)).toBe(78);
      await nav.getByRole("link", { name: "Revenue", exact: true }).hover();
      await expect(page.locator("[data-rail-tip]")).toHaveText(/^Revenue\s*G\s*R$/);
      expect(Math.round((await aside.boundingBox())!.width)).toBe(78);
      await page.mouse.move(700, 500);
      await expect(page.locator("[data-rail-tip]")).toHaveCount(0);

      // Keyboard focus shows the tooltip at once.
      await nav.getByRole("link", { name: "Settings", exact: true }).focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(page.locator("[data-rail-tip]")).toHaveText(/^Settings\s*G\s*S$/);

      // The top bar holds the page's name and the search field, nothing else: no "+", no avatar.
      await expect(page.getByRole("banner").getByRole("button")).toHaveCount(1);
      await expect(page.getByRole("banner").getByRole("button", { name: /Search conversations, deals, brands/ })).toBeVisible();
      await noAxeViolations(page);
    });

    test("Studio is one place with tabs, and each flag keeps gating its own entry", async ({ page }) => {
      await page.goto("/voice");
      const tabs = page.getByRole("navigation", { name: "Studio" });
      await expect(tabs.getByRole("link")).toHaveText(["Voice", "Offers"]);
      await expect(tabs.getByRole("link", { name: "Voice" })).toHaveAttribute("aria-current", "page");
      await tabs.getByRole("link", { name: "Offers" }).click();
      await expect(page).toHaveURL(/\/offers$/);
      await expect(page.getByRole("heading", { name: "Offers", level: 1 })).toBeVisible();
      await expect(rail(page).getByRole("link", { name: "Studio", exact: true })).toHaveAttribute("aria-current", "page");

      // With the flags on, Deals joins the rail after Inbox and About you closes Studio's tabs.
      await previews(page, { dealsWorkspace: true, creatorKnowledge: true });
      await page.goto("/voice");
      const places = rail(page).getByRole("list").first().getByRole("listitem");
      await expect(places).toHaveText([/^Today$/, /Inbox/, /^Deals$/, /^Revenue$/, /^Studio$/, /^Creators$/]);
      await expect(rail(page).getByRole("link", { name: "Deals", exact: true })).toHaveAttribute("href", "/deals");
      await expect(tabs.getByRole("link")).toHaveText(["Voice", "Offers", "About you"]);
      await tabs.getByRole("link", { name: "About you" }).click();
      await expect(page.getByRole("heading", { name: "About you", level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(tabs.getByRole("link", { name: "About you" })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveText(/^Studio\s*About you$/);
      await rail(page).getByRole("link", { name: "Deals", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible({ timeout: 30_000 });
      await expect(rail(page).getByRole("link", { name: "Deals", exact: true })).toHaveAttribute("aria-current", "page");
    });

    test("Creators opens a short menu: arrows move, Escape closes it and focus returns", async ({ page }) => {
      await page.goto("/ledger");
      const creators = rail(page).getByRole("button", { name: "Creators" });
      await creators.click();
      const menu = page.getByRole("menu", { name: "Creators" });
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("menuitem")).toHaveText([/All creators$/, /@diya\.moves.*\d+$/, /@rohan\.cooks.*\d+$/, /@ira\.wanders\s*Reconnect$/]);
      await expect(menu.getByRole("menuitem", { name: "All creators" })).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("menuitem", { name: /@diya\.moves/ })).toBeFocused();
      await page.keyboard.press("End");
      await expect(menu.getByRole("menuitem", { name: /@ira\.wanders/ })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(creators).toBeFocused();

      // From the keyboard: open, pick a creator, and their inbox opens.
      await page.keyboard.press("Enter");
      await expect(menu.getByRole("menuitem", { name: "All creators" })).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("menuitem", { name: /@diya\.moves/ })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/(inbox|thread\/[^?]+)\?account=ig-demo-diya/, { timeout: 30_000 });
      await expect(menu).toBeHidden();

      await creators.click();
      await menu.getByRole("menuitem", { name: "All creators" }).click();
      await expect(page).toHaveURL(/\/roster$/, { timeout: 30_000 });
      await expect(creators).toHaveAttribute("aria-expanded", "false");
    });

    test("Docky opens Today at his finds, all of them shown", async ({ page }) => {
      await page.goto("/ledger");
      await rail(page).getByRole("link", { name: /^Docky/ }).click();
      await expect(page).toHaveURL(/\/#finds$/, { timeout: 30_000 });
      const finds = page.locator("#finds");
      await expect(finds).toBeInViewport();
      await expect(finds.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
      await expect(finds.getByRole("list", { name: "Drafted for you" })).toBeVisible();
      // The card lands below the sticky top bar, not under it.
      const bar = await page.getByRole("banner").boundingBox();
      expect((await finds.boundingBox())!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);

      // Already on Today, folded again and scrolled away: Docky opens them again.
      await finds.getByRole("button", { name: "Show less" }).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await rail(page).getByRole("link", { name: /^Docky/ }).click();
      await expect(finds.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
      await expect(finds).toBeInViewport();

      // His badge is the number in the heading of his finds: one count, ready, drafted and to teach him alike.
      const total = Number((await finds.getByRole("heading", { level: 2 }).textContent())!.match(/^(\d+) things?/)![1]);
      expect(total).toBeGreaterThan(1);
      await expect(rail(page).getByRole("link", { name: new RegExp(`^Docky\\s?, ${total} finds$`) })).toBeVisible();
    });

    test("the top bar's search opens the palette, typing included", async ({ page }) => {
      await page.goto("/ledger");
      const field = page.getByRole("banner").getByRole("button", { name: /Search conversations, deals, brands/ });
      await field.click();
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await expect(palette).toBeVisible();
      await expect(palette.getByRole("combobox")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(palette).toBeHidden();
      await expect(field).toBeFocused();
      // Typing on the field starts the palette's search with that letter; focus alone never opens it.
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(palette).toBeHidden();
      await page.keyboard.press("o");
      await expect(palette.getByRole("combobox")).toHaveValue("o");
      await page.keyboard.type("ffers");
      await expect(palette.getByRole("option", { name: /^Offers/ }).first()).toBeVisible();
      await page.keyboard.press("Escape");
    });

    test("on the Inbox, “Search this inbox…” filters the list through ?q=", async ({ page }) => {
      await page.goto("/inbox");
      const search = page.getByRole("searchbox", { name: "Search this inbox" });
      await expect(search).toHaveAttribute("placeholder", "Search this inbox…");
      // One search: the list's own box is gone from md up.
      await expect(page.getByLabel("Search conversations")).toBeHidden();
      const rows = page.locator('section[aria-label="Big ones"] a[href^="/thread/"], section[aria-label="Everything else"] a[href^="/thread/"]');
      await expect(rows.first()).toBeVisible();
      const all = await rows.count();
      expect(all).toBeGreaterThan(1);

      // "/" focuses it, as the list's search did.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("/");
      await expect(search).toBeFocused();
      await search.fill("saffron");
      await expect(page).toHaveURL(/[?&]q=saffron/);
      // A search looks through every view, closed ones too, and lists what it found as Results (Inbox guide 01).
      const results = page.locator('section[aria-label="Results"] a[href^="/thread/"]');
      await expect(results).toHaveCount(1);
      await expect(results.first()).toHaveAttribute("href", /^\/thread\/t-saffron/);

      // Ctrl K still opens the palette from inside it.
      await search.press("ControlOrMeta+k");
      await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Command palette" })).toBeHidden();

      // Escape clears it and the whole list is back.
      await search.focus();
      await search.press("Escape");
      await expect(search).toHaveValue("");
      await expect(page).not.toHaveURL(/[?&]q=/);
      await expect(rows).toHaveCount(all);

      // The address leads: an inbox link with a search fills the field.
      await page.goto("/inbox?view=followups&q=urban");
      await expect(search).toHaveValue("urban");
      await expect(page.getByRole("region", { name: "Results" }).locator('a[href^="/thread/"]').first()).toHaveAttribute("href", /^\/thread\/t-urbanloom/);
    });

    test.describe("in the dark theme", () => {
      test.use({ colorScheme: "dark" });
      test("the rail sits a step lighter than the page, with a hairline edge", async ({ page }) => {
        await page.goto("/");
        const aside = rail(page).locator("xpath=..");
        await expect(aside).toBeVisible();
        const look = await aside.evaluate((element) => {
          const style = getComputedStyle(element);
          return { rail: style.backgroundColor, edge: style.borderRightColor, page: getComputedStyle(document.body).backgroundColor };
        });
        expect(look.rail).not.toBe(look.page);
        expect(look.edge).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
      });
    });
  });

  test.describe("on a phone", () => {
    test.skip(({ isMobile }) => !isMobile, "Phones keep the tab bar.");

    test("the tab bar stays as it was, with no rail and no top bar", async ({ page }) => {
      await page.goto("/");
      const tabs = rail(page);
      await expect(tabs).toHaveCount(1);
      await expect(tabs.getByRole("link")).toHaveText([/^Today$/, /Inbox/, /^Revenue$/, /^You$/]);
      await expect(page.getByRole("banner")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Creators" })).toHaveCount(0);
      // The inbox keeps its own search on phones: an icon beside the title that opens the field, with Cancel.
      await page.goto("/inbox");
      await page.getByRole("button", { name: "Search conversations" }).click();
      const field = page.getByRole("searchbox", { name: "Search conversations" });
      await expect(field).toBeFocused();
      await field.fill("kesar");
      await expect(page).toHaveURL(/[?&]q=kesar/);
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page).not.toHaveURL(/[?&]q=/);
      await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Search this inbox" })).toHaveCount(0);
    });
  });
});
