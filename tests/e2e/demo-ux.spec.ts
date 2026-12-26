import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { readFile } from "node:fs/promises";
import { startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// These exercise fictional in-browser demo data, never the API-backed gate.
test.describe("demo product UI regressions", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");

  async function noHorizontalOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }

  async function noAxeViolations(page: Page) {
    const results = await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(results.violations).toEqual([]);
  }

  test("a creator can start with Gmail alone and reach the reveal", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/onboarding");
    await page.getByRole("button", { name: "Get started" }).click();
    await expect(page.getByRole("heading", { name: "Where do your deals arrive?" })).toBeVisible();
    await expect(page.getByText("sends the text of your emails to OpenAI", { exact: false })).toBeVisible();
    // DemoStore.connectEmail returns a relative onboarding URL; no Google sign-in occurs.
    await page.getByRole("button", { name: "Connect Gmail" }).click();
    await expect(page).toHaveURL(/\/onboarding\?step=connect&email=connected$/);
    await expect(page.getByText("Gmail · Connected", { exact: false })).toBeVisible();
    // Instagram is still offered, not required.
    await expect(page.getByRole("button", { name: "Continue with Instagram" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "What do you sell?" })).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: "Listening to your last 30 days…" })).toBeVisible();
    await expect(page).toHaveURL(/step=reveal/, { timeout: 30_000 });
    await expect(page.getByText("in unanswered messages.", { exact: true })).toBeVisible();
  });

  test("onboarding respects declining voice learning through the scan and reveal", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Find the money hiding in your inbox." })).toBeVisible();
    // Where you're paid sits on the welcome screen, open to change before the workspace exists.
    await expect(page.getByText("Paid in Indian rupee")).toBeVisible();
    await page.getByRole("button", { name: "Change" }).click();
    await expect(page.getByRole("radio", { name: "Indian rupee" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Get started" }).click();
    // Instagram and Gmail are both offered on one step.
    await expect(page.getByRole("heading", { name: "Where do your deals arrive?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Connect Gmail" })).toBeVisible();
    // DemoStore.connectInstagram returns a relative onboarding URL; no external OAuth occurs.
    await page.getByRole("button", { name: "Continue with Instagram" }).click();
    await expect(page).toHaveURL(/\/onboarding\?step=connect&connected=diya\.moves/);
    await expect(page.getByText("Instagram · sample account")).toBeVisible();
    await page.waitForLoadState("networkidle"); // Full demo callback navigation must hydrate before the next click.
    await expect(page.getByRole("heading", { name: "You're connected." })).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "What do you sell?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Brand collaborations" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Drafts that sound like you" })).toBeVisible();
    await expect(page.getByText("Drafts stay off until you give permission.", { exact: false })).toBeVisible();
    const decline = page.getByRole("button", { name: "Not now" });
    await expect(decline).toBeEnabled();
    await decline.click();
    await expect(page.getByRole("heading", { name: "Listening to your last 30 days…" })).toBeVisible();
    await expect(page).toHaveURL(/step=reveal/, { timeout: 30_000 });
    await expect(page.getByText("Review each conversation before replying. Nothing sends without you.")).toBeVisible();
    await expect(page.getByText("Upper estimate", { exact: true })).toHaveCount(3);
    await expect(page.getByText("Potential value · lower estimate", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Where it is" })).toBeVisible();
    await expect(page.getByText(/draft.*ready|ready.*draft/i)).toHaveCount(0);
    await page.screenshot({ path: `.turbo/ui-audit-${testInfo.project.name === "mobile" ? "mobile" : "desktop"}-onboarding.png`, fullPage: true, animations: "disabled" });
    await page.goto("/voice");
    await expect(page.getByRole("heading", { name: "Teach DealDock how @diya.moves writes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn on voice learning" })).toBeVisible();
    await page.goto("/thread/t-monsoon");
    await expect(page.getByText("Writing-style permission is off for @diya.moves")).toBeVisible();
    await expect(page.getByRole("link", { name: "Review writing permissions" })).toHaveAttribute("href", "/voice?account=ig-demo-diya");
    await expect(page.getByRole("button", { name: "Generate draft" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Approve & send" })).toHaveCount(0);
  });

  test("all creators are identified and a conversation names its creator", async ({ page }) => {
    test.setTimeout(90_000); // Two full axe scans can be slow during local development builds.
    await page.goto("/inbox");
    await expect(page.getByRole("button", { name: "Creator: All creators" })).toBeVisible();
    // Conversation rows only; the reading pane's "Start with …" shortcut also links to a thread.
    const rows = page.locator("[data-thread-row]");
    await expect(rows.first()).toBeVisible();
    for (const row of await rows.all()) await expect(row).toContainText(/@(diya\.moves|rohan\.cooks|ira\.wanders)/);
    // A desk opens the top conversation by itself: scan the screen that ends up there, not the one on its way.
    if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(page.getByRole("button", { name: "Approve & send" })).toBeEnabled();
    await noHorizontalOverflow(page);
    await noAxeViolations(page);
    await page.goto("/thread/t-saffron");
    // The header says whose inbox replies: "Instagram DM · as @rohan.cooks"; the name opens the sender card.
    await expect(page.getByText("as @rohan.cooks", { exact: true })).toBeVisible();
    await noHorizontalOverflow(page);
    await noAxeViolations(page);
  });

  test("the channel switch lists one channel and survives opening a conversation", async ({ page }) => {
    await page.goto("/inbox");
    // The channel lives in the filter, beside the title.
    await page.getByRole("button", { name: "Filter conversations" }).click();
    await page.getByRole("dialog", { name: "Filter conversations" }).getByRole("radiogroup", { name: "Channel" }).getByRole("radio", { name: "Email" }).click();
    await expect(page).toHaveURL(/channel=email/);
    await page.keyboard.press("Escape");
    // An active channel shows as a chip under the tabs, and the filter button says filters are on.
    await expect(page.getByRole("button", { name: "Only Email. Show all channels" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Filter conversations (filters on)" })).toBeVisible();
    await expect(page.locator('[data-thread-row][data-channel="email"]').first()).toBeVisible();
    await expect(page.locator('[data-thread-row][data-channel="instagram"]')).toHaveCount(0);
    await page.locator('[data-thread-row][data-channel="email"]').first().click();
    await expect(page).toHaveURL(/\/thread\/[^?]+\?(.*&)?channel=email/);
  });

  test("invalid view falls back to the inbox", async ({ page }) => {
    await page.goto("/inbox?view=invalid");
    await expect(page.getByRole("tab", { name: /Needs you/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('a[href^="/thread/"]').first()).toBeVisible();
    await expect(page.getByText(/application error/i)).toHaveCount(0);
  });

  test("the payment link is a public page with no workspace around it", async ({ page }) => {
    // proxy.ts lets signed-out payers open /pay, so the shell must not wrap it in the workspace.
    await page.goto("/pay");
    await expect(page.getByRole("heading", { level: 1, name: "Checkout isn't available" })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByTestId("demo-mode")).toHaveCount(0);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Back to DealDock" })).toBeVisible();
    await noHorizontalOverflow(page);
    await noAxeViolations(page);
  });

  test("phone inbox filters provide 44px touch targets without overflow", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Phone-specific touch targets.");
    await page.goto("/inbox");
    const tabs = page.getByRole("tablist", { name: "Inbox views" }).getByRole("tab");
    // The demo has comment leads, so Comments joins the three views you act on once they load (waiting avoids counting too early).
    await expect(tabs).toHaveCount(4);
    // One creator picker and one filter beside the title.
    const filters = page.getByRole("button", { name: /^(Creator: |Filter conversations)/ });
    await expect(filters).toHaveCount(2);
    // One header row, the search, then the tabs: the header ends within the top 200px of a 390×844 screen.
    const header = await page.getByRole("tablist", { name: "Inbox views" }).boundingBox();
    expect(header!.y + header!.height).toBeLessThanOrEqual(200);
    // The demo's reconnect banner and the Big ones label come next, so the first conversation still starts in the top third.
    const first = await page.locator("[data-thread-row]").first().boundingBox();
    expect(first!.y).toBeLessThanOrEqual(280);
    for (const control of [...await tabs.all(), ...await filters.all()]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    await noHorizontalOverflow(page);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      // Reply next rows are built from the Inbox row's parts: Docky's next step and the one status mark stay inside the row.
      // Reply next keeps at most seven rows, biggest first; Lumen's email row has the longest subject.
      for (const id of ["t-monsoon", "e-lumen"] as const) {
        const row = page.locator(`[data-thread-row="${id}"]`).first();
        const marks = id === "t-monsoon" ? [row.locator("[data-next-step]"), row.getByText(/^Reply window: \d+[hm] left$/)] : [row.locator("[data-next-step]")];
        for (const metadata of marks) {
          await expect(metadata).toBeVisible();
          expect(await metadata.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const rowRect = element.closest("[data-thread-row]")!.getBoundingClientRect();
            if (rect.left < rowRect.left - 1 || rect.right > rowRect.right + 1) return false;
            for (let parent = element.parentElement; parent; parent = parent.parentElement) {
              if (!/hidden|clip|auto|scroll/.test(getComputedStyle(parent).overflowX)) continue;
              const bounds = parent.getBoundingClientRect();
              if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) return false;
            }
            return true;
          })).toBe(true);
        }
      }
      await noHorizontalOverflow(page);
    }
  });

  test("on a phone, a tap on Slide to send sends nothing", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "The slide is the phone's send control.");
    await page.goto("/thread/t-kesar");
    const draft = page.getByLabel("Review and edit before sending");
    await expect(draft).toHaveValue(/Heyy/, { timeout: 30_000 });
    const knob = page.getByRole("button", { name: "Approve & send" });
    await knob.tap();
    // The arrow nudges to show it slides, and settles back without sending.
    await page.waitForTimeout(800);
    await expect(page.getByRole("status").filter({ hasText: /Sending to/ })).toHaveCount(0);
    await expect(knob).toBeVisible();
    await expect(draft).toHaveValue(/Heyy/);
  });

  test("account, view and search survive opening a thread and returning", async ({ page }, testInfo) => {
    await page.goto("/inbox?account=ig-demo-diya&view=followups&q=urban");
    await page.locator('a[href^="/thread/t-urbanloom"]').click();
    await expect(page).toHaveURL(/\/thread\/t-urbanloom\?/);
    const back = page.getByRole("link", { name: "Back to inbox", includeHidden: true });
    const href = await back.getAttribute("href");
    expect(href).not.toBeNull();
    const url = new URL(href!, "http://localhost");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ account: "ig-demo-diya", view: "followups", q: "urban" });
    if (testInfo.project.name === "mobile") {
      await back.click();
      await expect(page.getByLabel("Search conversations")).toHaveValue("urban");
      // A search looks through every view (Inbox guide 01); the view comes back once it's cleared.
      await expect(page).toHaveURL(/[?&]view=followups/);
      await page.getByLabel("Search conversations").fill("");
      await expect(page.getByRole("tab", { name: /Follow-ups/ })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("button", { name: "Creator: @diya.moves" })).toBeVisible();
    }
  });

  test("draft controls are progressive and protect edits on regenerate", async ({ page }) => {
    await page.goto("/thread/t-monsoon");
    const group = page.getByRole("group", { name: "Steer the draft" });
    // Four steers up front; the rest behind "More reply options".
    for (const name of ["Shorter", "Warmer", "More formal", "Add my rate"]) await expect(group.getByRole("button", { name })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Ask their budget" })).toBeHidden();
    await group.getByRole("button", { name: "More reply options" }).click();
    await expect(page.getByRole("menu", { name: "More reply options" }).getByRole("menuitem", { name: "Ask their budget" })).toBeVisible();
    await page.keyboard.press("Escape");
    const composer = page.getByLabel("Review and edit before sending");
    // A typed steer rewrites the draft; nothing in the tools row sends, and the footer says nothing goes without you.
    await expect(page.getByText("Nothing sends without you", { exact: false })).toBeVisible();
    await expect(group.getByRole("button", { name: /send/i })).toHaveCount(0);
    await group.getByLabel("Ask Docky to change something").fill("mention I'm free from the 20th");
    await group.getByRole("button", { name: "Rewrite", exact: true }).click();
    await expect(composer).toHaveValue(/I'm free from the 20th\./);
    await expect(group.getByLabel("Ask Docky to change something")).toHaveValue("");
    await composer.fill("My edited draft stays here.");
    await page.getByRole("button", { name: "Regenerate draft" }).click();
    const alert = page.getByRole("alert").filter({ hasText: "Replace your edits" });
    await expect(alert.getByRole("button", { name: "Replace", exact: true })).toBeVisible();
    await alert.getByRole("button", { name: "Keep mine" }).click();
    await expect(composer).toHaveValue("My edited draft stays here.");
    await noHorizontalOverflow(page);
  });

  test("new offers require an explicit creator or shared scope", async ({ page }) => {
    await page.goto("/offers");
    await page.getByRole("button", { name: "Add offer", exact: true }).first().click();
    // The offer form's picker; the rate-card link has its own "Creator" picker on this page.
    const creator = page.getByRole("dialog", { name: "Add an offer" }).getByLabel("Creator", { exact: true });
    await expect(creator).toHaveValue("");
    await expect(creator.locator('option[value="shared"]')).toHaveText("Shared across every creator");
  });

  test("Today prioritizes an actionable closing window", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Where the money is" })).toContainText("In talks");
    // Tonight: the closing reply in focus, its draft inline, a calm clock. A count beside the title, no carousel dots.
    const tonight = page.getByRole("region", { name: /^(Tonight|For today)/ });
    await expect(tonight.getByRole("heading", { name: "Reply to Tiffin Theory" })).toBeVisible();
    await expect(tonight).toContainText(/left · closes/);
    await expect(tonight).toContainText("Nothing sends without you");
    await expect(tonight).not.toContainText(/1 of \d/);
    await expect(page.getByRole("status").filter({ hasText: /Sending to/ })).toHaveCount(0);
    // The draft is edited and approved right here, with the usual undo: nothing went until the person pressed it.
    await tonight.getByRole("button", { name: /^Edit the draft to Tiffin Theory/ }).click();
    const field = tonight.getByRole("textbox", { name: "Reply to Tiffin Theory" });
    await expect(field).toBeFocused();
    await field.fill("Hi! Happy to run it for your team. Which date, and in person or online? – D");
    await tonight.getByRole("button", { name: /^Approve & send your reply to Tiffin Theory/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sending to @tiffin" })).toBeVisible();
    await expect(tonight.getByRole("heading", { name: "Reply to Tiffin Theory" })).toHaveCount(0);
    // Undo puts it back, with the edit.
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(tonight.getByRole("heading", { name: "Reply to Tiffin Theory" })).toBeVisible();
    await expect(tonight.getByText("Which date, and in person or online?", { exact: false })).toBeVisible();
  });

  test("Docky briefs Today, rests on an empty list and asks for help on Check", async ({ page }) => {
    // Three pages, each compiled on its first visit on a cold CI server.
    test.setTimeout(120_000);
    await page.goto("/");
    // At most three things, most urgent first, each done right there; the broken connection waits under Up next.
    const tonight = page.getByRole("region", { name: /^(Tonight|For today)/ });
    await expect(tonight.getByRole("button", { name: /^Approve & send your reply to Tiffin Theory/ })).toBeVisible();
    await expect(tonight.getByRole("button", { name: "Reconnect @ira.wanders" })).toBeVisible();
    // Remind opens in place: Docky drafts the reminder from the deal. TeaLeaf wrote 14 minutes ago (the Inbox's looks-paid case),
    // so its Instagram window is open and the reminder is sent here, after approval; Mark paid opens the usual sheet.
    await tonight.getByRole("button", { name: "Remind TeaLeaf" }).click();
    await expect(tonight.getByText(/A quick nudge on the ₹70,800/)).toBeVisible();
    await expect(tonight.getByRole("button", { name: /Send reminder/ })).toBeVisible();
    await expect(tonight.getByRole("link", { name: /Copy and open Instagram/ })).toHaveCount(0);
    await tonight.getByRole("button", { name: "Mark paid", exact: true }).click();
    await expect(page.getByRole("dialog", { name: /paid/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await tonight.getByRole("button", { name: "Close: Remind TeaLeaf" }).click();
    await expect(tonight.getByText(/A quick nudge on the ₹70,800/)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "This week" })).toHaveCount(0);
    // Revenue no longer carries This week (Revenue guide, Pinned 3): its band leads with the month.
    await page.goto("/ledger");
    await expect(page.getByText(/sales? you confirmed/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "This week" })).toHaveCount(0);
    // Check (Inbox guide 09 · B): one message at a time, Docky's guess first, and nothing is sent from there.
    await page.goto("/review");
    await expect(page.getByRole("button", { name: /^Yes, / }).or(page.getByText("What is it?"))).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Nothing is sent|nothing is sent/).first()).toBeAttached();
  });

  test("a disconnected creator's thread asks for reconnection before replying", async ({ page }) => {
    await page.goto("/thread/t-ferns");
    await expect(page.getByText("Reconnect @ira.wanders to reply.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Reconnect Instagram" })).toHaveAttribute("href", "/settings#instagram");
    await expect(page.getByRole("button", { name: "Approve & send" })).toHaveCount(0);
  });

  test("closed reply windows give a truthful follow-up instruction", async ({ page }) => {
    await page.goto("/thread/t-peakfuel");
    // The closed window is said once, by the composer; no banner repeats it (Inbox redesign, 08 · A8).
    await expect(page.getByRole("region", { name: "Quiet for a while" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Copy and open Instagram/ })).toBeVisible();
    await expect(page.getByText("Instagram's reply window has closed.", { exact: false })).toBeVisible();
    await expect(page.getByText(/follow-up.*below|drafted below/i)).toHaveCount(0);
    await expect(page.getByLabel("Review and edit before sending")).toHaveCount(0);
  });

  test("revenue filters persist in the URL and CSV matches the displayed creator and month", async ({ page }) => {
    await page.goto("/roster");
    // The table on a desk, one card per creator on a phone: only the one on screen has a role.
    await page.getByRole("link", { name: "Revenue for @diya.moves" }).click();
    await expect(page).toHaveURL(/account=ig-demo-diya/);
    const creator = page.getByRole("button", { name: /^Revenue for:/ });
    await expect(creator).toHaveAccessibleName("Revenue for: @diya.moves");
    await page.getByRole("button", { name: "Previous month" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("month")).toMatch(/^\d{4}-\d{2}$/);
    const scopedUrl = new URL(page.url());
    expect(scopedUrl.searchParams.get("account")).toBe("ig-demo-diya");
    const month = scopedUrl.searchParams.get("month")!;
    await page.reload();
    await expect(creator).toHaveAccessibleName("Revenue for: @diya.moves");
    // A past month opens on its sales: a table on a desk, cards on a phone.
    const sales = page.getByTestId("sale-row").or(page.getByTestId("sale-card")).filter({ visible: true });
    await expect(sales.first()).toBeVisible();
    const rupees = (text: string) => Number(/₹([\d,]+)/.exec(text)![1]!.replaceAll(",", ""));
    const displayed = (await sales.allInnerTexts()).map(rupees).sort((a, b) => a - b);
    const downloadPromise = page.waitForEvent("download");
    const exportButton = page.getByRole("button", { name: /^Export \w+ CSV$/ });
    if (!(await exportButton.isVisible())) {
      await page.getByRole("button", { name: "More Revenue actions" }).click();
      await page.getByRole("menuitem", { name: /^Export \w+ CSV$/ }).click();
    } else await exportButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`dealdock-revenue-${month}.csv`);
    const csv = await readFile((await download.path())!, "utf8");
    const lines = csv.trim().split(/\r?\n/);
    expect(lines[0]).toBe("date,brand_or_client,creator,type,for,invoice,fee_inr,tds_inr");
    const rows = lines.slice(1).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((cell) => cell[1] ?? cell[2]!));
    expect(rows.map((row) => Number(row[6])).sort((a, b) => a - b)).toEqual(displayed);
    for (const row of rows) {
      expect(row[0]).toMatch(new RegExp(`^${month}-`));
      expect(row[2]).toBe("diya.moves");
    }
    await creator.click();
    await page.getByRole("menuitemradio", { name: "All creators" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("account")).toBeNull();
    expect(new URL(page.url()).searchParams.get("month")).toBe(month);
  });

  test("capture current product screens", async ({ page }, testInfo) => {
    const device = testInfo.project.name === "mobile" ? "mobile" : "desktop";
    for (const [route, name] of [["/", "home"], ["/roster", "roster"], ["/ledger", "ledger"]]) {
      await page.goto(route);
      await expect(page.getByTestId("demo-mode")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      if (route === "/ledger") {
        await page.getByRole("button", { name: /^Revenue for/ }).click();
        await page.getByRole("menuitemradio", { name: /^@diya/ }).click();
        await expect.poll(() => new URL(page.url()).searchParams.get("account")).toBe("ig-demo-diya");
        await page.getByRole("button", { name: "Previous month" }).click();
        await expect.poll(() => new URL(page.url()).searchParams.get("month")).toMatch(/^\d{4}-\d{2}$/);
        expect(new URL(page.url()).searchParams.get("account")).toBe("ig-demo-diya");
      }
      await page.screenshot({ path: `.turbo/ui-audit-${device}-${name}.png`, fullPage: true, animations: "disabled" });
    }
  });

  // Check says where you are as "1 of 5" (Inbox guide 09 · B): on a desk beside its progress bar, on a phone in its header.
  const where = (page: import("@playwright/test").Page) => page.getByText(/^\d+ of \d+( · nothing is sent)?$/).first();

  test("skipping review cards preserves the queue and advances focus", async ({ page }) => {
    await page.goto("/review");
    const heading = page.locator("article h2");
    await expect(heading).toBeVisible({ timeout: 30_000 });
    await expect(where(page)).toHaveText(/^1 of \d+/);
    const total = Number((await where(page).innerText()).match(/of (\d+)/)![1]);
    const first = await heading.innerText();
    for (let i = 0; i < total; i++) {
      await page.getByRole("button", { name: "Not sure, skip" }).click();
      if (i < total - 1) await expect(heading).toBeFocused();
    }
    await expect(page.getByRole("heading", { name: "Left for later" })).toBeFocused();
    await expect(page.getByText(`${total} skipped messages still need a decision.`, { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "All sorted" })).toHaveCount(0);
    await page.getByRole("button", { name: "Review skipped" }).click();
    await expect(heading).toHaveText(first);
    await expect(heading).toBeFocused();
    await expect(where(page)).toHaveText(/^1 of \d+/);
  });

  test("undo restores a review decision to the queue", async ({ page }) => {
    await page.goto("/review");
    const heading = page.locator("article h2");
    await expect(heading).toBeVisible({ timeout: 30_000 });
    await expect(where(page)).toHaveText(/^1 of \d+/);
    const first = await heading.innerText();
    await page.getByRole("button", { name: /^Yes, / }).click();
    await expect(where(page)).toHaveText(/^2 of \d+/);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(where(page)).toHaveText(/^1 of \d+/);
    await expect(heading).toHaveText(first);
    await expect(heading).toBeFocused();
  });
});
