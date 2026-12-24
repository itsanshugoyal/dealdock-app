import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { previewsOff, startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// The Inbox redesign (docs/redesign/2026-12-17-inbox-design-guide). Fictional demo data only; nothing leaves the demo.
// Run against the demo server: E2E_BASE_URL=... E2E_START_WEB=false E2E_DEMO_PRODUCT=true E2E_REAL_PRODUCT=false.
test.describe("the Inbox, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }

  test.describe("the list", () => {
    test.skip(({ isMobile }) => isMobile, "The desk list and its reading pane");

    test("groups Needs you into Big ones and Everything else, each with its count and the least it could be worth", async ({ page }) => {
      await page.goto("/inbox");
      const big = page.getByRole("region", { name: "Big ones" });
      await expect(big).toBeVisible({ timeout: 30_000 });
      await expect(big.getByRole("heading", { name: /Big ones\s*8 · ₹6\.3L\+/ })).toBeVisible();
      await expect(page.getByRole("region", { name: "Everything else" }).getByRole("heading")).toContainText("₹1L+");
      await expect(page.getByText(/^\d+ need you/).first()).toContainText("need you");
    });

    test("opens the top conversation of the view on a desk, and its row says Docky's next step", async ({ page }) => {
      await page.goto("/inbox");
      await page.waitForURL(/\/thread\//, { timeout: 30_000 });
      await expect(page.locator("[data-next-step]").first()).toBeVisible();
    });

    test("a message that arrives waits behind '1 new · Show', and Show brings it in", async ({ page }) => {
      await page.goto("/inbox");
      await expect(page.getByRole("region", { name: "Big ones" })).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-thread-row="t-urbanloom"]')).toHaveCount(0);
      await page.evaluate(() => {
        window.sessionStorage.setItem("dealdock-demo-incoming", JSON.stringify([{ threadId: "t-urbanloom", text: "Hi Diya, following up: can we do 2 reels at your rate?" }]));
        window.dispatchEvent(new Event("focus"));
      });
      const pill = page.getByRole("button", { name: /1 new · Show/ });
      await expect(pill).toBeVisible({ timeout: 10_000 });
      // The rows did not move under the pointer.
      await expect(page.locator('[data-thread-row="t-urbanloom"]')).toHaveCount(0);
      await pill.click();
      await expect(page.locator('[data-thread-row="t-urbanloom"]')).toBeVisible();
      await expect(pill).toHaveCount(0);
    });

    test("with commentLeads off there are three tabs and no Comments", async ({ page }) => {
      await previews(page, { commentLeads: false });
      await page.goto("/inbox");
      const tabs = page.getByRole("tablist", { name: "Inbox views" }).getByRole("tab");
      await expect(tabs.first()).toBeVisible({ timeout: 30_000 });
      await expect(tabs).toHaveCount(3);
      await expect(page.getByRole("tab", { name: /Comments/ })).toHaveCount(0);
    });
  });

  test("Check sorts one card at a time, Z undoes the choice and 8 skips", async ({ page }) => {
    await page.goto("/review");
    // "1 of 5" says where you are: beside the progress bar on a desk, in the header on a phone.
    const where = page.getByText(/^\d+ of \d+( · nothing is sent)?$/).first();
    await expect(page.getByRole("heading", { name: "Check", level: 1 })).toBeAttached({ timeout: 30_000 });
    await expect(where).toHaveText(/^1 of \d+/);
    await expect(page.getByRole("button", { name: /Not sure, skip/ })).toBeVisible();
    await page.keyboard.press("5"); // Fan
    await expect(where).toHaveText(/^2 of \d+/);
    await page.keyboard.press("z");
    await expect(where).toHaveText(/^1 of \d+/);
    // N (change label) and U are gone.
    await page.keyboard.press("n");
    await expect(where).toHaveText(/^1 of \d+/);
    await page.keyboard.press("8");
    await expect(where).toHaveText(/^2 of \d+/);
  });
});

// Docky's read must never take a big share of the screen (design guide 06 · E, memory rule): measured on every demo
// conversation at the two widths the desk uses. The pinned area is the header plus the deal strip; the open read is the card.
test.describe("the conversation's heights, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "Measured at the desk and tablet sizes below");

  for (const size of [{ width: 1366, height: 768 }, { width: 768, height: 1024 }]) {
    test(`pinned area ≤ 112 px and open read ≤ 210 px at ${size.width} wide`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(size);
      await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff({ dealRead: true, dealsWorkspace: true, brandReview: true, paymentDetection: true, commentLeads: true, creatorKnowledge: true, invoices: true })));
      const ids = new Set<string>();
      for (const view of ["needs", "followups", "waiting", "closed"]) {
        await page.goto(`/inbox?view=${view}`);
        await page.waitForTimeout(1_200);
        for (const href of await page.locator('a[href^="/thread/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""))) ids.add(href.split("?")[0]!);
      }
      expect(ids.size).toBeGreaterThan(15);
      let opened = 0;
      for (const href of ids) {
        await page.goto(href);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(250);
        const header = await page.locator("header.dd-glass").first().boundingBox();
        expect(header, `${href}: header`).not.toBeNull();
        expect(header!.height, `${href}: header plus strip`).toBeLessThanOrEqual(112);
        const read = page.locator('[data-read="open"]');
        if (await read.count()) {
          opened += 1;
          const box = await read.first().boundingBox();
          expect(box!.height, `${href}: open read`).toBeLessThanOrEqual(210);
        }
      }
      expect(opened, "some conversations show an open read").toBeGreaterThan(3);
    });
  }
});

// Banners, the strip, the read and the closed window (design guide 05 to 08). Fictional data; nothing leaves the demo.
test.describe("the conversation, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "Desk layout");
  const ALL = { dealRead: true, dealsWorkspace: true, brandReview: true, paymentDetection: true, commentLeads: true, creatorKnowledge: true, invoices: true };

  test.beforeEach(async ({ page }) => {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(ALL)));
  });

  test("Docky's read sits under their message, folds after a reply, and the sent panel names the next conversation", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/thread/t-kesar");
    const read = page.locator('[data-read="open"]');
    await expect(read).toBeVisible({ timeout: 30_000 });
    // In the timeline (it scrolls with the messages), not in the pinned header.
    expect(await read.evaluate((node) => Boolean(node.closest("header")))).toBe(false);
    await expect(page.getByLabel("Review and edit before sending")).toHaveValue(/Heyy/);
    await page.getByRole("button", { name: "Approve & send" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Sending to/ })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /Reply sent to/ })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole("button", { name: /^Next: \S/ })).toBeVisible();
    // The reply asked for the brief, deliverables, timeline and usage: Docky's read folds to one line saying what it covered.
    const folded = page.locator('[data-read="folded"]');
    await expect(folded).toBeVisible();
    await expect(folded).toContainText(/Your reply asked|still to ask|You replied/);
  });

  test("Brightleaf's yes banner records the deal: the strip appears and the timeline gets one grey line", async ({ page }) => {
    await page.goto("/thread/t-brightleaf");
    await expect(page.getByRole("region", { name: "Sounds like a yes" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid="deal-strip"]')).toHaveCount(0);
    await page.getByRole("region", { name: "Sounds like a yes" }).getByRole("button", { name: /^Record .*deal$/ }).click();
    const sheet = page.getByRole("dialog", { name: "Record a deal" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Amount (₹)")).toHaveValue("75000");
    await sheet.getByRole("button", { name: "Fill from conversation" }).click();
    await expect(sheet.getByLabel("What", { exact: true })).not.toHaveValue("");
    await sheet.getByRole("button", { name: "Save deal" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('[data-testid="deal-strip"]')).toBeVisible();
    await expect(page.getByText(/^Deal recorded · /)).toBeVisible();
    await expect(page.getByRole("region", { name: "Sounds like a yes" })).toHaveCount(0);
  });

  test("TeaLeaf's looks-paid banner opens Mark paid with the TDS Docky read", async ({ page }) => {
    await page.goto("/thread/t-sale-16");
    const banner = page.getByRole("region", { name: "Looks paid" });
    await expect(banner).toBeVisible({ timeout: 30_000 });
    await expect(banner).toContainText("₹64,800");
    await banner.getByRole("button", { name: /^Mark paid/ }).click();
    const dialog = page.getByRole("dialog", { name: /paid/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(/^TDS they held/)).toHaveValue("6000");
  });

  test("a closed window: the header says so once, and 'I sent it in Instagram' moves the thread out of Needs you", async ({ page }) => {
    await page.goto("/thread/t-peakfuel");
    await expect(page.getByText("Window closed").first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "I sent it in Instagram" }).click();
    await expect(page.getByText("Marked as sent. Moved to Waiting.")).toBeVisible();
    await page.goto("/inbox?view=needs");
    await expect(page.locator('a[href^="/thread/t-peakfuel"]')).toHaveCount(0);
  });

  test("the deal strip shows on a conversation with a deal and the header opens it", async ({ page }) => {
    await page.goto("/thread/t-expo");
    await expect(page.locator('[data-testid="deal-strip"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: /^Open deal/ }).first()).toBeVisible();
  });

  test("one deal, one place: the strip has Mark done and no link of its own, and the old card isn't repeated", async ({ page }) => {
    await page.goto("/thread/t-founders");
    const strip = page.getByTestId("deal-strip");
    await expect(strip).toContainText("Founder fitness session", { timeout: 30_000 });
    await expect(strip.getByRole("link")).toHaveCount(0);
    await expect(strip.getByRole("button", { name: "Mark done" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Open deal/ })).toHaveCount(1);
    await expect(page.getByRole("article", { name: "Founder fitness session" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Send terms recap" })).toHaveCount(0);
  });

  // Their next message and the reply Docky then writes, as a live refresh brings them in.
  async function arrives(page: Page, threadId: string, text: string, draft: string) {
    await page.evaluate((item) => {
      window.sessionStorage.setItem("dealdock-demo-incoming", JSON.stringify([item]));
      window.dispatchEvent(new Event("focus"));
    }, { threadId, text, draft });
  }

  test("they write again: an untouched draft follows, and what you typed stays until you choose Docky's", async ({ page }) => {
    await page.goto("/thread/t-kesar");
    const box = page.getByLabel("Review and edit before sending");
    await expect(box).toBeVisible({ timeout: 30_000 });
    await arrives(page, "t-kesar", "Our budget is 40k", "First new reply.");
    await expect(box).toHaveValue("First new reply.");

    await box.fill("My own words");
    await arrives(page, "t-kesar", "Also two stories?", "Second new reply.");
    await expect(page.getByText("Docky wrote a new reply.")).toBeVisible();
    await expect(box).toHaveValue("My own words");
    await page.getByRole("button", { name: "Use Docky's" }).click();
    await expect(box).toHaveValue("Second new reply.");
    await expect(page.getByText("Docky wrote a new reply.")).toHaveCount(0);
  });

  test("a rewrite that makes the draft shorter leaves the composer open, with the new words on screen", async ({ page }) => {
    await page.goto("/thread/t-kesar");
    const box = page.getByLabel("Review and edit before sending");
    await expect(box).toBeVisible({ timeout: 30_000 });
    const before = await box.inputValue();
    for (const chip of ["Shorter", "Warmer"]) {
      await page.getByRole("group", { name: "Steer the draft" }).getByRole("button", { name: chip, exact: true }).click();
      await expect(page.getByRole("button", { name: "Undo change" })).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(1_000);
      await expect(box).toBeVisible();
      await expect(page.getByText(/^Reply ready/)).toHaveCount(0);
    }
    expect(await box.inputValue()).not.toBe(before);
  });

  test("they write again inside the undo window: nothing is sent, and the composer has the new reply", async ({ page }) => {
    await page.goto("/thread/t-kesar");
    const box = page.getByLabel("Review and edit before sending");
    await expect(box).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /^Approve & send/ }).click();
    await arrives(page, "t-kesar", "Wait, the budget changed to 10k", "Thanks for telling me about the budget.");
    await expect(page.getByText(/^They wrote again before this went, so nothing was sent/)).toBeVisible({ timeout: 30_000 });
    await expect(box).toHaveValue("Thanks for telling me about the budget.");
    await expect(page.getByText(/^Reply sent to/)).toHaveCount(0);
  });

  test("a message that arrives while you read back doesn't move the page: a New message pill does", async ({ page }) => {
    await page.goto("/thread/t-sale-16");
    await expect(page.locator("[data-message-id]").first()).toBeVisible({ timeout: 30_000 });
    // Read back: scroll the conversation's scroller up, again if the first load was still taking it to the end.
    await expect.poll(() => page.evaluate(() => {
      const end = document.querySelector("[data-message-id]");
      let node: Element | null = end;
      while (node && !(node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
      const scroller = node ?? document.scrollingElement;
      scroller?.scrollTo({ top: 0 });
      return scroller?.scrollTop ?? 0;
    }), { timeout: 20_000, intervals: [400, 800, 1200] }).toBe(0);
    await page.waitForTimeout(400);
    await expect.poll(() => page.evaluate(() => {
      let node: Element | null = document.querySelector("[data-message-id]");
      while (node && !(node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
      return (node ?? document.scrollingElement)?.scrollTop ?? 0;
    })).toBe(0);
    await page.evaluate(() => {
      window.sessionStorage.setItem("dealdock-demo-incoming", JSON.stringify([{ threadId: "t-sale-16", text: "One more thing: can you also do a story on Friday?" }]));
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const pill = page.getByRole("button", { name: "New message" });
    await expect(pill).toBeVisible({ timeout: 30_000 });
    await pill.click();
    await expect(pill).toHaveCount(0);
    await expect(page.locator("[data-message-id]").filter({ hasText: "can you also do a story on Friday?" })).toBeInViewport();
  });

  test("something spotted after the conversation opens doesn't cover their newest message", async ({ page }) => {
    if (test.info().project.name !== "mobile") await page.setViewportSize({ width: 1036, height: 743 });
    await page.goto("/thread/t-sale-16");
    const ask = page.getByRole("button", { name: "Ask Docky for a draft" });
    await expect(ask).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Looks paid" })).toBeVisible();
    // The conversation opens on its last line, with the payment banner under it.
    await expect.poll(() => ask.evaluate((button) => {
      const target = [...document.querySelectorAll("*")].filter((node) => node.contains(button) && node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)).at(-1) ?? document.scrollingElement!;
      return Math.round(target.scrollHeight - target.clientHeight - target.scrollTop);
    })).toBeLessThanOrEqual(8);
    // How far their newest message reaches under the composer.
    const covered = () => ask.evaluate((button) => {
      const composer = button.closest(".sticky")!;
      const last = [...document.querySelectorAll("[data-message-id]")].at(-1)!;
      return Math.round(last.getBoundingClientRect().bottom - composer.getBoundingClientRect().top);
    });
    await page.waitForTimeout(1000);
    await expect.poll(covered).toBeLessThanOrEqual(0);
    await ask.evaluate((button) => {
      const banner = document.createElement("div");
      banner.style.height = "110px";
      button.closest(".sticky")!.prepend(banner);
    });
    await expect.poll(covered).toBeLessThanOrEqual(0);
  });
});

// Flags: each one's off state hides exactly its part, and with every optional flag off the Inbox is still whole (02 · B1).
test.describe("flags and the phone, in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });
  const ALL = { dealRead: true, dealsWorkspace: true, brandReview: true, paymentDetection: true, commentLeads: true, creatorKnowledge: true, invoices: true };
  const OFF = { dealRead: false, dealsWorkspace: false, brandReview: false, paymentDetection: false, commentLeads: false, creatorKnowledge: false };

  async function previews(page: Page, on: Record<string, boolean>) {
    await page.addInitScript((value) => window.localStorage.setItem("dealdock-demo-previews", value), JSON.stringify(previewsOff(on)));
  }
  async function noAxeViolations(page: Page) {
    expect((await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("the filter opens Coaching and courses by stage, and closes it again", async ({ page }) => {
    await page.goto("/inbox?view=followups");
    const filter = page.getByRole("button", { name: /^Filter conversations/ });
    await filter.click({ timeout: 30_000 });
    const panel = page.getByRole("dialog", { name: "Filter conversations" });
    await panel.getByRole("button", { name: /^Coaching and courses · \d+/ }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("stage")).toBe("lead");
    await expect(page.getByRole("group", { name: "Stage" })).toBeVisible();
    await expect(filter).toHaveAccessibleName("Filter conversations (filters on)");
    await filter.click();
    await expect(panel.getByRole("button", { name: /^Coaching and courses/ })).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: /^Coaching and courses/ }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("stage")).toBeNull();
    await expect(page.getByRole("group", { name: "Stage" })).toHaveCount(0);
  });

  test("the filter tapped before the page's script runs still opens with its choices", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async (route) => { await held; await route.continue(); });
    await page.goto("/inbox", { waitUntil: "commit" });
    await page.getByRole("button", { name: "Filter conversations" }).click({ timeout: 30_000 });
    release();
    await expect(page.getByRole("dialog", { name: "Filter conversations" }).filter({ visible: true }).getByRole("button", { name: /^Waiting/ })).toBeVisible({ timeout: 30_000 });
  });

  test("caught up: says so, and how fast replies went out this week", async ({ page }) => {
    // A creator with no conversations: the list has nothing that needs a reply.
    await page.goto("/inbox?account=ig-none");
    await expect(page.getByText("All caught up", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("This week you usually reply in 2h 10m, 1h 30m faster than last week.")).toBeVisible();
    await noAxeViolations(page);
  });

  test("dealRead off: Docky's read is one line of the brief or nothing, never the three columns", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desk");
    await previews(page, { ...ALL, dealRead: false });
    await page.goto("/thread/t-kesar");
    await expect(page.getByLabel("Review and edit before sending")).toHaveValue(/Heyy/, { timeout: 30_000 });
    await expect(page.locator('[data-read="open"], [data-read="folded"]')).toHaveCount(0);
  });

  test("dealsWorkspace off: a recorded deal is one quiet line that points to Revenue, with no deal strip", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desk");
    await previews(page, { ...ALL, dealsWorkspace: false });
    await page.goto("/thread/t-expo");
    await expect(page.getByRole("link", { name: "See in Revenue" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid="deal-strip"]')).toHaveCount(0);
  });

  test("paymentDetection off: TeaLeaf has no looks-paid banner", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desk");
    await previews(page, { ...ALL, paymentDetection: false });
    await page.goto("/thread/t-sale-16");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Looks paid" })).toHaveCount(0);
  });

  test("every optional flag off: three tabs, rows, the yes banner, the composer and Record deal", async ({ page, isMobile }) => {
    test.skip(isMobile, "Desk");
    await previews(page, OFF);
    await page.goto("/inbox");
    await expect(page.getByRole("tablist", { name: "Inbox views" }).getByRole("tab")).toHaveCount(3, { timeout: 30_000 });
    await expect(page.locator("[data-thread-row]").first()).toBeVisible();
    await page.goto("/thread/t-brightleaf");
    await expect(page.getByRole("region", { name: "Sounds like a yes" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Record deal", exact: true })).toBeVisible();
    await expect(page.locator('[data-read="open"], [data-read="folded"]')).toHaveCount(0);
  });

  test("a phone conversation hides the tab bar, and Record a deal is a sheet", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phone");
    await previews(page, ALL);
    await page.goto("/inbox");
    await expect(page.locator("[data-thread-row]").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("navigation").getByRole("link", { name: /Inbox/ }).first()).toBeVisible();
    await page.goto("/thread/t-kesar");
    await expect(page.getByLabel("Review and edit before sending")).toBeAttached({ timeout: 30_000 });
    await expect(page.getByRole("navigation").getByRole("link", { name: /^Revenue/ })).toHaveCount(0);
    // The header names the action in a word on a phone.
    await expect(page.getByRole("button", { name: "Record deal", exact: true })).toContainText("Record");
    await page.getByRole("button", { name: "Record deal", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Record a deal" });
    await expect(sheet).toBeVisible();
    // Record a deal is full screen on a phone (11 · B6).
    const box = await sheet.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.height).toBeGreaterThanOrEqual(viewport.height - 2);
  });

  test("the phone composer shows three lines of the draft, then Edit and Approve, and never folds to one line", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phone");
    await previews(page, ALL);
    await page.goto("/thread/t-kesar");
    const draft = page.getByLabel("Review and edit before sending");
    await expect(draft).toBeAttached({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Edit draft" })).toBeVisible();
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(500);
    await expect(draft).toBeVisible();
    await expect(page.getByRole("button", { name: /Review$/ })).toHaveCount(0);
  });

  test("a long-press on a row opens its menu, and Open goes to the conversation", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phone");
    await previews(page, ALL);
    await page.goto("/inbox");
    const row = page.locator('[data-thread-row="t-kesar"]');
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.dispatchEvent("contextmenu");
    const menu = page.getByRole("dialog", { name: /Kesar/ });
    await expect(menu.getByRole("button", { name: "Move to waiting" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Open in Instagram" })).toBeVisible();
    await menu.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page).toHaveURL(/\/thread\/t-kesar/);
  });

  test("no accessibility violations on the list, a conversation and Check", async ({ page }) => {
    test.setTimeout(120_000);
    await previews(page, ALL);
    for (const url of ["/inbox", "/thread/t-kesar", "/review"]) {
      await page.goto(url);
      await page.waitForTimeout(1_500);
      await noAxeViolations(page);
    }
  });
});
