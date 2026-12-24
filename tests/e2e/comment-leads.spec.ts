import { expect, test, type Page } from "@playwright/test";
import { settledAxe } from "./axe";
import { startWithPreviewsOff } from "./previews-off";

test.beforeEach(startWithPreviewsOff);

// Fictional demo comments only: nothing reaches Instagram, and every reply waits for a person.
test.describe("comment leads in the demo", () => {
  test.skip(process.env.E2E_DEMO_PRODUCT !== "true", "Requires an explicitly started local demo app.");
  test.use({ reducedMotion: "reduce" });

  async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  async function noAxeViolations(page: Page) {
    expect((await (await settledAxe(page)).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }

  test("a creator sets a keyword in Settings, per creator on Roster", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/settings#comment-leads");
    const section = page.locator("#comment-leads");
    await expect(section).toContainText("When someone comments one of these words on your post, DealDock drafts a private reply for you to approve.");
    const diya = section.getByRole("list", { name: "Keywords for @diya.moves" });
    await expect(diya).toContainText("PRICE");
    await expect(diya).toContainText("LINK");

    const field = section.getByRole("textbox", { name: "Keyword" });
    await field.fill("x".repeat(31));
    await section.getByRole("button", { name: "Add" }).click();
    await expect(section.getByText("Keep each keyword to 30 characters.")).toBeVisible();
    await field.fill("  price ");
    await section.getByRole("button", { name: "Add" }).click();
    await expect(section.getByText("price is already a keyword.")).toBeVisible();
    await field.fill("  how   much ");
    await section.getByRole("button", { name: "Add" }).click();
    await expect(page.getByText("Comments with how much now get a private reply drafted.")).toBeVisible();
    await expect(diya.getByText("how much", { exact: true })).toBeVisible();
    await expect(field).toHaveValue("");

    // Another creator's keywords are their own.
    await section.getByRole("combobox", { name: "Keywords for" }).selectOption({ label: "@rohan.cooks" });
    const rohan = section.getByRole("list", { name: "Keywords for @rohan.cooks" });
    await expect(rohan).toContainText("RECIPE");
    await expect(rohan).not.toContainText("PRICE");
    await rohan.getByRole("button", { name: "Remove the keyword RECIPE" }).click();
    await expect(section.getByText("No keywords yet.")).toBeVisible();
    await noOverflow(page);
    await noAxeViolations(page);
  });

  test("leads are listed from Today; one is edited and sent privately, one skipped, and the expired one cleared", async ({ page, isMobile }) => {
    test.setTimeout(120_000);
    await page.goto("/");
    // Docky's finds: See all opens the drafts in place; each reply still waits for a person's send.
    const finds = page.locator("#finds");
    const seeAll = finds.getByRole("button", { name: "See all" });
    await expect(seeAll).toHaveAttribute("aria-expanded", "false", { timeout: 30_000 });
    await seeAll.click();
    await expect(finds.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    // One row per comment reply (Today guide 06 · C), each opening its own lead in Comments.
    const drafted = finds.getByRole("list", { name: "Drafted for you" });
    await expect(drafted.locator('[data-drafted="comment"]')).toHaveCount(4);
    await expect(drafted).toContainText("commented PRICE");
    await expect(drafted).toContainText("private reply drafted");
    await noAxeViolations(page);
    const first = drafted.getByRole("link", { name: /^Review the reply to @/ }).first();
    await expect(first).toHaveAttribute("href", /^\/inbox\?view=comments&lead=/);
    await first.click();
    await expect(page).toHaveURL(/\/inbox\?view=comments&lead=/);
    await page.goto("/inbox?view=comments");

    const tab = page.getByRole("tab", { name: "Comments 4" });
    await expect(tab).toHaveAttribute("aria-selected", "true");
    // Every creator's keywords on Roster's "All creators"; each lead names whose post it was.
    await expect(page.getByText("Private replies to people who commented PRICE, LINK or RECIPE. Nothing sends until you approve it.")).toBeVisible();

    // A comment opens in the reading pane, like a conversation: the soonest to close first, in red.
    const sana = page.locator('[data-comment-lead="cl-sana"]');
    await expect(sana).toContainText("@sana.runs");
    await expect(sana).toContainText("price for the cohort??");
    await expect(sana.getByText(/hours? left/)).toHaveClass(/text-docky-ink/);
    await sana.click();
    await expect(page).toHaveURL(/lead=cl-sana/);
    await expect(sana).toHaveAttribute("aria-current", "true");
    const pane = page.getByRole("article", { name: "Comment from @sana.runs" });
    // A phone has room for the short form under the name ("3 hours left"); a desk shows the chip.
    await expect(pane.getByText(isMobile ? /hours? left/ : /to reply privately/)).toBeVisible();
    await expect(pane.getByRole("link", { name: /Open post/ })).toHaveAttribute("href", /^https:\/\/www\.instagram\.com\//);
    const reply = page.getByRole("textbox", { name: "Private reply to @sana.runs" });
    await expect(reply).toHaveValue(/Strength Basics cohort is ₹7,999/);
    await noOverflow(page);
    await noAxeViolations(page);

    // Draft again puts a new draft in the box, even over the person's own edit.
    const firstDraft = await reply.inputValue();
    await reply.fill("my own words");
    await page.getByRole("button", { name: "Draft again" }).click();
    await expect(reply).not.toHaveValue("my own words");
    await expect(reply).not.toHaveValue(firstDraft);

    // Edit, then approve: the same Sending bar and undo window as a DM, then Sent.
    await reply.fill("Heyy Sana! The cohort is ₹7,999 and starts 1 Dec: https://example.com/diya/strength-basics Want a spot? – D");
    await page.getByRole("button", { name: "Approve & send privately" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sending to @sana.runs" })).toBeVisible();
    await expect(page.getByText("Private reply sent to @sana.runs.")).toBeVisible({ timeout: 15_000 });
    // What happens next, in one line (Inbox guide 09 · A2).
    await expect(pane.getByText(/Sent privately to @sana\.runs\..*If they write back, the conversation moves to Needs you\./)).toBeVisible();
    await expect(pane.getByText("Heyy Sana! The cohort is ₹7,999 and starts 1 Dec", { exact: false })).toBeVisible();
    if (isMobile) {
      // A phone shows the comment on its own screen; the list is one tap back. The rest is covered on the desk.
      await pane.getByRole("link", { name: "Next: @arjun.fit" }).waitFor();
      await page.goto("/inbox?view=comments");
      await expect(page.getByRole("tab", { name: "Comments 3" })).toBeVisible();
      return;
    }
    await expect(page.getByRole("tab", { name: "Comments 3" })).toBeVisible();
    await page.locator("summary", { hasText: /^Sent\s*2$/ }).click();

    // Nothing moves on by itself: "Next" names the next comment. Skip it (the one after opens at once), undo, then skip it for real.
    const arjun = page.locator('[data-comment-lead="cl-arjun"]');
    await pane.getByRole("link", { name: /Next: @arjun\.fit/ }).click();
    await expect(page.getByRole("article", { name: "Comment from @arjun.fit" })).toBeVisible();
    await expect(arjun).toHaveAttribute("aria-current", "true");
    const comment = page.getByRole("article", { name: "Comment from @arjun.fit" });
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(comment).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole("button", { name: "Undo" }).click();
    // Undo reopens it. Until then the next comment is on screen, and Skip would skip that one.
    await expect(comment).toBeVisible({ timeout: 15_000 });
    await expect(arjun).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(arjun).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole("tab", { name: "Comments 2" })).toBeVisible({ timeout: 15_000 });

    // Past its 7 days: one folded line, no reply possible, and cleared on request.
    const late = page.getByRole("region", { name: /past 7 days/ });
    await expect(late).toContainText("1 comment past 7 days");
    await late.getByRole("button", { name: "Show" }).click();
    await expect(late).toContainText("@neel.moves");
    await late.locator("[data-comment-lead]").click();
    await expect(page.getByRole("article", { name: "Comment from @neel.moves" }).getByText("Too late to reply privately").first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: /Private reply/ })).toHaveCount(0);
    await late.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByText("Cleared 1 comment too late to answer.")).toBeVisible();
    await expect(late).toHaveCount(0);

    // Who sent what is on record.
    await page.goto("/activity");
    await expect(page.getByText("sent a private reply to @sana.runs", { exact: false })).toBeVisible();
  });
});
