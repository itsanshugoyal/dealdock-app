# Design check: every screen against its guide (21 December)

Each screen was compared with its design guide or approved mockup, part by part, on screenshots at 1440, 1024 and 390 px, in light and dark, on Roster and Solo, with the flags on and off. This file records what was found, what was fixed, what was changed on purpose, and what is left.

**Guides used:** Deals (`2026-12-17-deals-design-guide`, 13 sheets), Today (`2026-12-17-today-design-guide`, 11), Inbox (`2026-12-17-inbox-design-guide`), Revenue (`2026-12-18-revenue-design-guide`, 12), Studio (`2026-12-19-studio`, Workbench v2-1), Creators (`2026-12-20-creators`, main page A and creator page 1 · Cover). Pages without a guide (Offers, About you, Settings, Activity, Ready drafts) were checked against DESIGN.md and the other screens.

Nothing in this pass sends a message, and no flag changed its default.

## 1. Shared frame and parts

| Part | Found | Fix |
|---|---|---|
| Small capitals (`text-eyebrow`) | Used 11 times but never defined, so every eyebrow fell back to 16 px | Token added (11/16, 700, 0.07em). A scan for classes that produce no CSS found no others |
| Page width | Pages had their own widths, so left edges jumped between screens and didn't line up with the top bar | One `--dd-page-w` (1362 px) for every page; narrow pages cap their content inside it |
| Page title | Sizes differed per screen | `.dd-page-title` (26/32, 700), used by every page |
| Page header | The subtitle sat beside the picker or button, so on a phone it was squeezed into a column (About you, Your voice, Offers) | Subtitle under both, as DESIGN.md says |
| Card corners | 14 px; the guides draw 16 | `--radius-card: 16px` |
| Rail | The current place was a grey tile; the guide has an orange-tinted tile with an orange icon | `rail-active` tint and `rail-accent` updated |
| Top bar | Opaque; the guide draws the canvas grey, see-through | `dd-glass-canvas`, plain canvas under reduced transparency |
| Card toolbars, switches, ticks | Each screen drew its own | `dd-tool`, `dd-seg`, `dd-check` |
| Docky's open find | Plain tint | `dd-find`: peach with a hairline of his orange |
| Offline | Today and Revenue each drew a bar under the app's strip, so offline showed twice | One strip for the app: "You're offline. Showing what you saw at 7:42 pm. Sending, saving and exports wait until you're back; nothing is queued." |
| Docky in the rail | A link to Today's finds | His own page while `dockyPage` is on (section 8); Today's finds while it's off |
| Search fields | Chrome drew its own × beside the field's Clear button, so every search had two | The native one is hidden; the field's own Clear stays |
| Command palette and shortcuts | Still said "Check these (N)" and "Review" for the Check view | "Check, N to sort" and a "Check" group, the Inbox's own word |
| Leftover components | Old deal card, deal-work rows, kit pieces (ValueBreakdown, ScamWarning, Stat, Sparkline, ProgressRing, DockyNote, PaymentHintLine, ReviewLine…) no longer used anywhere | Removed, so new work doesn't copy old patterns |

## 2. Today

**Fixed:** chart labels that overlapped and cut-off titles; a draft being edited now says "Esc cancels · Ctrl ↵ sends" instead of "In your voice"; the finds header on a phone keeps the title whole (counts move into the rows, "Review one at a time"); Docky's finds link to his page; hiding the setup steps offers Undo (08 · B5); Today's own offline bar removed in favour of the app's strip; an unused `team` prop removed from the money strip.

**On purpose:**
- After Approve & send, the item leaves at once and the toast carries the 5-second Undo. The guide's dimmed row (E3) wasn't built: two places to undo the same thing.
- A late payment promoted from Up next shows "Draft a reminder" rather than a reminder already written, because writing one costs an AI call.

**First run (02 · A1):** the demo can now start as a new account (Settings › Previews › Start with), so this was checked on a desk and a phone, in light and dark. Fixed: two buttons in the hero, a money strip of zeros, an empty This week, "0 sales you confirmed", a flat chart at ₹0, "You're all caught up" before anything had arrived, and a setup list longer than the rest of the page. Your voice and About you showed an error before Instagram was connected, Deals opened a form that couldn't be saved, and Revenue had disabled buttons; all four now offer Connect Instagram.

## 3. Inbox and a conversation

**Fixed:** the list row, header, sender card, deal strip, timeline, scam strip and next-step rule against the guide's desk sheets; Comments and Check against their sheets; offline: Send is disabled and the promise line reads "You're offline. Nothing is queued: send when you're back."; demo drafts now carry their missing facts, so Tiffin Theory's next step is "Set your price", not "Review draft"; a brand that only left payment terms open no longer gets "Ask for the brief" (core next-step rule 7 read the facts as text when they were objects); the deal strip under the header was 2 px too tall, so a conversation with a deal pinned 114 px instead of the guide's 112 (its rows are now 42 px).

**Also fixed:** skipping a comment, then Undo, could leave you on the next comment, so a second Skip skipped the wrong one. Undo now reopens the comment it brought back.

Sheet 12 is the foundations sheet; its tokens are covered by section 1.

## 4. Deals

**Fixed:** the home list (icon map in one place, table, toolbar, header, creator picker) and the opened deal against sheets 06 and 08–10; on a phone the piece switcher scrolls sideways and keeps each piece's name.

**Sheet 04 (search, filters, calendar), compared this pass:**
- A search with no deal used to show a bare "No deals". It now says "No deal matches “q”". When the name is a conversation that isn't a deal yet, it says so and offers "Open the conversation"; otherwise it points to the Inbox, where brands that haven't agreed live. "Clear search" is always there.
- Each filter option shows how many deals it would leave, as the guide draws ("Late · 2").
- In the week view, a live session shows its time ("6 pm · Stage session") and every chip has a second line: the brand, or "not approved yet" for a post the brand hasn't approved.

**Sheet 07 (a deal's life), compared this pass:**

| Moment | Found | Fix |
|---|---|---|
| B8 · all posted, waiting for money | "Nothing to do right now", without the amount or when it's due | "NOTHING TO DO · ₹66,080 is due Tue 29 Dec · Today reminds you if it's late." The guide's "Copy invoice link" wasn't built: invoices have no link of their own yet |
| B11 · paid, done | "Nothing to do right now · Paid in full", and Pitch again was the page's filled button | "ALL DONE · Nothing left on this deal · Earned ₹75,000 · 2 pieces · 12 days from yes to paid", a green tick, Pitch again as an outline button |
| B12 · cancelled | Next up was an empty card with a "0"; the reel still said "To make" and offered "Paste a link" and "Add a piece"; the reason was nowhere on the page | The card ends with "Cancelled Mon 30 Nov · “reason” (only you see this)"; Next up has one row, "CANCELLED · Nothing to do on this deal" with Pitch again; a piece that never went live reads "Dropped · deal cancelled" (08 · A8) with no tabs to act on, and Add a piece and the phone's action bar are gone |
| All | Next up showed a "0" count | The count shows only when something waits |
| Pieces | "2 stories" read as "SESSION 1 OF 1", and "The 2 stories is live" | "STORY 1 OF 1", "The 2 stories are live" |
| Results tab | A piece marked live by hand said "after it's live" | "to add" |

**Phone (sheet 12 · A):** the deal card's buttons sat beside the name, so a short deal squeezed its title to "Kiwi…" and its details to one word a line. The way back ("‹ Deals"), the deal-to-deal arrows and the menu (Edit deal, Cancel deal, Delete deal) now sit above the card, as the guide draws.

**On purpose:** "Change date" moves a date instead of dragging it on the calendar; the figures sit above the board and calendar too. The switcher puts the piece that needs you first and a done one last, as sheet 06 draws it; sheet 07's frames keep the deal's own order.

**Dialogs (05 · C4, 09 · D4 and F1), compared this pass:**
- **Cancel deal** is titled "Cancel the Pune Run Expo deal?" and says "The pieces stop and leave Needs you. What's paid stays paid." It had a "Void the unpaid invoice" tick box, but the server refused to cancel a deal with an unpaid invoice standing, so unticking it only led to an error. It now offers the guide's two choices: "Void the unpaid invoice" (picked, with "DM-2026-27-003 · ₹66,080 becomes void; its number stays used") and "Keep it open", and the server accepts the second when the person asks for it. A kept invoice stays in Owed to you and can still be paid. A part-paid invoice can't be voided, so the dialog says what stays owed. "Keep the deal" replaces "Keep it".
- **Void invoice** had two dialogs: the deal page's matched the guide, but the invoice preview's (used from Revenue and the conversation) was titled "Void this invoice?" and took no reason. Both now use the guide's one, titled with the number, with a private reason kept in History, labelled like the cancel dialog's.
- **Remind** called a reminder sent elsewhere "I reminded them", hidden in a one-item ⋯ menu, while the invoice menu called it "Mark reminded". It's now a "Mark reminded" button in the sheet's footer.

**Links (09 · B8 and the deal menu):** "Copy deal link" copies the page's address for people in the workspace. "Copy invoice link" (flag `invoiceLinks`, off by default) copies a private link where the brand reads the invoice, how to pay it and its PDF without signing in; the same menu turns it off.

**Also fixed:** a cancelled deal said "Next post Reel 2 in 3 days", and the QR on a part-paid invoice's PDF asked for the full amount instead of what's left. Next up counted "due today" and "in 3 days" in UTC days, so in India between midnight and 5:30 am a post three days away didn't yet block on the brand's approval while the deal card said "in 3 days · not approved yet"; it now counts in the workspace's time zone.

**Different from the guide:** the deal menu has Delete deal, and no "Download invoices" (each invoice row downloads its own PDF; Pitch again is in Next up once a deal is paid or cancelled).

## 5. Revenue

**Fixed:**
- **Year and tax tables:** tabs, sort menus, search, a type chip, rows that open, the ⋯ menu on invoices, rows made for a phone, and footers like "Top 10 of 24".
- **Figures band:** the dividers were offset because the glow counted as a grid cell.
- **Figures in a past month:** "Owed to you today", and "Of N sales" under Average sale.
- **Record a deal** also shows in Year and tax (02 · B6).
- **Mark paid** says "Paid in full Sat 19 Dec · now in December's sales". It says nothing like that for a part payment.
- **The sale sheet** shows when the sale was invoiced, and the brand sheet says how many days each brand took to pay.
- **Offline:** Revenue's own bar was removed (see section 1).

**Checked:** sheets 01–12; 02 for the page states and 10 for motion.

**Checked and correct:** GlowTonic's "4 days" counts from the invoice.

**On purpose:**
- The light toast style is used across the app.
- The creator picker shows handles, because it's shared with other screens.
- The monthly goal is set in a small dialog.
- "Not a payment" is one click with Undo.
- The sheet has no History.
- Record a deal opens the Deals drawer.

## 6. Studio

**Built:** the approved Workbench (v2-1), which had never been built.
- **Left:** a compact "Sounds like you" score above what Docky knows: how you write, rules, edits to confirm, the replies he learns from, speaking voice, learning, offers, About you and Leave to me.
- **Middle:** "Try a reply". Pick a message from this creator's inbox or a sample, then "Write a reply in my voice". Steering chips rewrite at once, or you can tell Docky what to change. "What Docky used" lists what the reply drew on: rules, offers, past replies, what he knows and lessons, with missing facts in amber.
- **Right:** "Needs you" (brands that asked something Docky didn't know, and what he noticed in your edits). The left list opens its parts in this column instead.
- **Below 1280 px:** three tabs, Try a reply · Knows · Needs you.

Old links such as /voice#learning still open their part, including from Studio itself. Closing a part clears the link, so the same link works again. Nothing here sends.

**Numbers in the draft:** each fact whose words are in the reply has a number beside them and on its row, and choosing one lights both. The preview works out which words came from which fact. A fact that shaped the whole reply has an icon instead. A message the creator answers themselves is never the one picked first, because its draft is only their holding line.

**Different from the mockup:**
- There is no "Compare with a generic reply" and no "Check all 5".
- A "brands asked" row names the conversation, not the exact fact, because inbox rows don't carry the draft.

**Also fixed:** About you's eyebrow no longer repeats the handle shown in the picker beside it.

## 7. Creators

The main page matches A · Desk, and the creator page matches 1 · Cover. **Fixed:** the cover tiles on deal rows; "First month with sales" when there's nothing to compare with.

## 8. Docky's page (new, flag `dockyPage`, default off)

Docky has his own page, `/docky`, opened from the rail and from "See all" on Today's finds:
- **Main column:** what's ready to apply (one open at a time, the rest as lines), what he drafted, and the messages he wants you to teach him.
- **Side column:** what he's watching, what he writes from, and what was handled lately.

Each answer opens the same sheet, dialog or conversation as everywhere else, and nothing on the page sends. While the flag is off, the rail and /docky go to Today's finds. Checked in light and dark, on Solo, at 1024 px and on a phone. Turn it on in Settings › Previews in the demo.

## 9. Pages without a guide

Offers, About you, Settings, Activity and Ready drafts were checked on a desk and a phone, in light and dark. They share the frame and fixes above. **On purpose:** on a phone, Settings has both group chips and "Jump to a setting": the chips pick a group, the select picks a section inside it.

## 10. Tests

The demo browser suite had fallen behind the redesigns (finds that open one at a time, the one Mark paid dialog, Check's "1 of N", the new comment and email wording, Revenue's phone cards). The specs now follow the guides, and new ones cover the Workbench, Docky's page, a cancelled deal and cancelling one, keeping an invoice open, copying deal and invoice links (with `invoiceLinks` on and off), Studio's numbers and a new account's first day.

Final runs on 22 December, on the code as committed:

| Check | Result |
|---|---|
| Demo browser suite, Chromium (desk) | 151 passed, 6 skipped (phone-only), 0 failed, start to finish |
| Demo browser suite, Pixel 7 (phone) | 130 passed, 27 skipped (desk-only), 0 failed, start to finish |
| Integration gate (real Postgres and Redis) | 19 files, 102 tests passed; 2000 DM load test (p99 15.2 s, budget 60 s); deletion drill; mock-provider pilot |
| Unit tests | 1,786 passed, 103 skipped, 0 failed |
| Type checks (web, api, worker, core, db, ai) and boundary lint | clean |

**After merging main (22 December, 41 commits: voice rebuild, speaking-voice gates, billing claim sweep, flags hidden until loaded, Clerk refresh, Sentry and PostHog, the front page):**

| Check | Result |
|---|---|
| Demo browser suite, Chromium (desk) | 151 passed, 6 skipped, 0 failed |
| Demo browser suite, Pixel 7 (phone) | 130 passed, 27 skipped, 0 failed |
| Unit tests | 1,849 passed, 114 skipped, 0 failed |
| Type checks (web, api, worker, core, db, ai) and boundary lint | clean |

The browser runs used Turbopack with main's Sentry build wrapper left out on the test laptop only, because Turbopack's link for that wrapper can't be created on its D: drive (Windows error 1392). Vercel builds keep the wrapper; nothing in the demo suite touches Sentry. The workspace export and the deletion drill now also cover brand reviews, post suggestions, deal notes and invoice payments, and the creators' Instagram profile is in the export.

Earlier full runs had failed on timing (fixed by waiting for the right state) and on the time-zone bug noted under §4 Deals (it showed only between midnight and 5:30 am in India).

## 11. Still to do

1. Reviewing the public invoice page and turning `invoiceLinks` on, after the accountant's sign-off on invoices (tracked in pending.md, with migration `202612210001_invoice_links`).
2. Turning `dockyPage` on, and removing the flag (tracked in pending.md).
