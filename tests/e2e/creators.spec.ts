import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo data only. Creators, Your page, what brands see, shortlists and
// Leave to me are off by default; the demo's Settings › Previews (localStorage)
// turns them on in this browser, as the API's flags would.
test.describe("Creators and Leave to me in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });

  const ALL = { dealRead: true, dealsWorkspace: true, creatorKnowledge: true, instagramProfileSync: true, creatorPages: true, brandPage: true, brandShortlist: true, leaveToMe: true };
  async function start(page: Page, on: Record<string, boolean>, plan = "roster") {
    await page.addInitScript(([value, as]) => {
      window.localStorage.setItem("dealdock-demo-previews", value!);
      window.localStorage.setItem("dealdock-demo-plan", as!);
    }, [JSON.stringify(previewsOff(on)), plan]);
  }
  async function sound(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect((await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
  const phone = (name: string) => name === "mobile";

  test("with the previews off, nothing points at them", async ({ page }) => {
    await start(page, {});
    await page.goto("/roster");
    await expect(page.getByRole("heading", { name: "All creators" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shortlist for a brand" })).toHaveCount(0);
    await page.goto("/shortlist");
    await expect(page.getByRole("heading", { name: "Shortlists aren't available here." })).toBeVisible();
    await page.goto("/s/not-a-real-link");
    await expect(page.getByRole("heading", { name: "This page isn't available." })).toBeVisible();
    await page.goto("/voice");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Leave to me", { exact: true })).toHaveCount(0);
  });

  test("the list puts whoever needs the team first at the top, and opens a creator's page", async ({ page }, testInfo) => {
    await start(page, ALL);
    await page.goto("/roster");
    if (phone(testInfo.project.name)) {
      const first = page.getByTestId("creator-card").first();
      await expect(first).toContainText("@ira.wanders");
      await expect(first).toContainText("Instagram disconnected");
      await sound(page);
      await page.getByRole("link", { name: "Who's free" }).click();
      await expect(page.getByRole("region", { name: "Diya" })).toContainText(/Free from \d{1,2} [A-Z][a-z]{2}/); // the demo calendar moves with today; freeFrom has unit tests
      await page.getByRole("link", { name: "Creators", exact: true }).click();
      await page.getByRole("button", { name: /^Diya \d+ to reply$/ }).click();
      await page.getByRole("link", { name: "Open @diya.moves's page" }).click();
    } else {
      const rows = page.getByTestId("creator-row");
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(0)).toContainText("Reconnect Instagram");
      await expect(rows.nth(1)).toContainText("@diya.moves");
      await expect(page.getByTestId("creators-noticed")).toContainText("may clash with GlowTonic");
      await sound(page);
      await rows.nth(1).getByRole("link", { name: "@diya.moves" }).click();
    }
    await expect(page).toHaveURL(/\/roster\/ig-demo-diya$/);
    await expect(page.getByRole("heading", { level: 1, name: "Diya Mehra" })).toBeVisible();
  });

  test("every tab of a creator's page opens from its address, and passes axe", async ({ page }) => {
    await start(page, ALL);
    for (const [tab, says] of [["", "Needs you"], ["?tab=deals", "Asking for dates"], ["?tab=money", "Owed"], ["?tab=brand", "Diya's page for brands"], ["?tab=setup", "Writing voice"], ["?tab=team", "Only your team sees these"]] as const) {
      await page.goto(`/roster/ig-demo-diya${tab}`);
      const open = page.getByRole("tabpanel");
      await expect(open.getByText(says).first()).toBeVisible();
      await expect(page.getByRole("tab", { selected: true })).toBeInViewport();
      await sound(page);
    }
    await page.goto("/roster/ig-nobody");
    await expect(page.getByRole("heading", { name: "That creator isn't in this workspace." })).toBeVisible();
  });

  test("a manager gathers questions, picks who looks after a creator and leaves a note", async ({ page }) => {
    await start(page, ALL);
    await page.goto("/roster/ig-demo-rohan");
    await page.getByRole("button", { name: "Ask Rohan" }).first().click();
    const ask = page.getByRole("dialog", { name: "Message for Rohan" });
    await expect(ask).toContainText("3 questions from 2 conversations");
    await expect(ask).toContainText("You send it");
    await ask.getByRole("checkbox").first().uncheck();
    await expect(ask).toContainText("2 quick things");
    await ask.getByRole("button", { name: "Copy message" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Hi Rohan! 2 quick things/);

    await page.goto("/roster/ig-demo-ira");
    await page.getByRole("button", { name: "Assign someone" }).click();
    const who = page.getByRole("dialog", { name: "Who looks after Ira" });
    await who.getByRole("radio", { name: /Kabir Rao/ }).check();
    await who.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("button", { name: "Looked after by Kabir" })).toBeVisible();

    await page.getByRole("tab", { name: /^Team/ }).click();
    await page.getByRole("textbox", { name: /Something the team should know|note/i }).fill("Only answers on WhatsApp.");
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByRole("tabpanel").getByText("Only answers on WhatsApp.", { exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Team 1" })).toBeVisible();
  });

  test("a shortlist says why to the team, only when to the brand, and waits in the reply", async ({ page }) => {
    await start(page, ALL);
    await page.goto("/shortlist?thread=t-kesar");
    await expect(page.getByLabel("What it's for")).toHaveValue(/^2 reels \+ 3 stories, /);
    await expect(page.getByText(/^No other skincare brands until .*, for GlowTonic$/)).toBeVisible();
    await page.getByRole("checkbox", { name: /@rohan\.cooks/ }).check({ force: true });
    const preview = page.getByRole("region", { name: "What Kesar & Clay sees" });
    await expect(preview).toContainText("2 creators for Kesar & Clay");
    await expect(preview).not.toContainText("GlowTonic");
    await sound(page);

    await page.getByRole("button", { name: "Copy link" }).first().click();
    await expect(page.getByText("Link copied.")).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/s\/[\w-]{20,}$/);

    // The same choices keep the same link, and it waits in the draft: nothing is sent.
    await page.getByRole("button", { name: "Put the link in the reply" }).click();
    await expect(page).toHaveURL(/\/thread\/t-kesar/);
    await expect(page.getByText("The link is in your reply. Read it before you send it.")).toBeVisible();
    await expect(page.getByText(link).or(page.locator("textarea").filter({ hasText: link })).first()).toBeVisible();
    await expect(page).not.toHaveURL(/shortlist=/);
    await expect(page.getByRole("button", { name: /Approve & send/ }).first()).toBeEnabled();

    // The brand's page, then off.
    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1, name: "2 creators for Kesar & Clay" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Creators" }).getByRole("listitem").first()).toContainText("@diya.moves");
    await expect(page.locator("body")).not.toContainText("GlowTonic");
    await sound(page);
    await page.goto("/shortlist");
    await page.getByRole("button", { name: "Turn off the link for Kesar & Clay" }).click();
    await expect(page.getByText("The link for Kesar & Clay is off.")).toBeVisible();
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "This page isn't available." })).toBeVisible();
  });

  test("Your page on Solo: no list, and the link shows brands only what was picked", async ({ page }, testInfo) => {
    await start(page, ALL, "solo");
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Creators", exact: true })).toHaveCount(0);
    await page.goto("/roster/ig-demo-diya");
    await expect(page).toHaveURL(/\/roster$/);
    await expect(page.getByRole("heading", { level: 1, name: "Diya Mehra" })).toBeVisible();
    await expect(page.getByText(/Roster plan/)).toHaveCount(0);
    await sound(page);

    await page.goto("/roster?tab=brands");
    await page.getByRole("button", { name: /Make .*link/ }).first().click();
    await expect(page.getByText("Link ready. Copy it into any chat.")).toBeVisible();
    await page.getByRole("checkbox", { name: "GlowTonic", exact: true }).click({ force: true });
    await page.getByRole("switch", { name: /First free date/ }).click();
    const preview = page.getByRole("region", { name: "What brands see" });
    await expect(preview).toContainText(/Free (now|from)/);
    await expect(preview).toContainText("GlowTonic");
    await sound(page);
    const href = await page.getByRole("link", { name: phone(testInfo.project.name) ? /See it|Open it/ : "Open it" }).first().getAttribute("href");
    await page.goto(href!);
    await expect(page.getByRole("heading", { level: 1, name: "@diya.moves" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: /GlowTonic$/ })).toBeVisible();
    await expect(page.getByText("Pune Run Expo")).toHaveCount(0);
    await expect(page.getByText("₹75,000")).toHaveCount(0);
    await sound(page);
  });

  test("Settings works on every plan, and the demo's plan switch changes what shows", async ({ page }, testInfo) => {
    await start(page, ALL);
    await page.goto("/settings#previews");
    const plan = page.getByRole("radiogroup", { name: "Show the demo as" }).or(page.getByRole("group", { name: "Show the demo as" })).first();
    await expect(plan).toBeVisible();
    if (!phone(testInfo.project.name)) await expect(page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Creators" })).toBeVisible();
    await plan.getByText("Solo", { exact: true }).click();
    if (phone(testInfo.project.name)) await expect(page.getByRole("link", { name: /^Your page/ })).toBeAttached();
    else await expect(page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Creators" })).toHaveCount(0);
  });

  test("Leave to me drafts only the holding line until the creator asks for more", async ({ page }) => {
    await start(page, ALL);
    await page.goto("/voice#leave-to-me");
    const section = page.locator("#leave-to-me");
    await section.scrollIntoViewIfNeeded();
    await section.getByRole("button", { name: "A contract" }).click();
    await expect(section.getByText(/^Left to you:/)).toBeVisible();
    await section.getByRole("button", { name: "Your rates" }).click();
    await expect(section.getByText("Docky would draft an answer.")).toBeVisible();

    await page.goto("/thread/t-tidal");
    await expect(page.getByRole("button", { name: "Draft an answer anyway" })).toBeVisible();
    await sound(page);
    await page.getByRole("button", { name: "Draft an answer anyway" }).click();
    await expect(page.getByRole("button", { name: "Draft an answer anyway" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Approve & send/ }).first()).toBeVisible();
  });
});
