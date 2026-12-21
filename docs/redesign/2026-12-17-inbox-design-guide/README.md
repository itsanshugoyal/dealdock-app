# Inbox design guide (17 December 2026)

This guide covers the Inbox in twelve sheets: the list at `/inbox` and an opened conversation at `/thread/[id]`. The sheets show every part and state, every banner and flow, the phone layout and the rules under them. Build the Inbox from this guide, as Deals is built from the [Deals design guide](../2026-12-17-deals-design-guide/README.md) and Today from the [Today design guide](../2026-12-17-today-design-guide/README.md).

It keeps the layout chosen on 16 December: direction 2, two panes, with next-step chips ([audit](../2026-12-16-inbox-audit.md)). It fixes what the audit found, and it uses the Deals words, pills and dialogs wherever the Inbox shows the same thing.

The source scripts are in `D:\code\.tools\tmp\mockups\inbox-guide\gNN.cjs`, built with the `screen-design-guide` kit. All data is the demo workspace as of Wednesday 16 December 2026, 9:47 pm IST.

## The sheets

| # | Sheet | What it settles |
|---|---|---|
| 01 | [The list: tabs, filters and search](01-list-tabs-filters-search.png) | The four tabs (Needs you, Follow-ups, Check, Comments); the filter, Waiting and Closed views, search and no results; the creator picker; the "N new · Show" pill |
| 02 | [Page states](02-page-states.png) | First run, first sync, all caught up, a busy day, loading, reconnect, offline, couldn't load, one creator, and every flag off |
| 03 | [The list row](03-list-row.png) | The row's three lines; 21 states, from new to closed; the next-step chip and its tone; the one status mark; the time-left rule |
| 04 | [The conversation, annotated](04-conversation-annotated.png) | The desk with numbered pins. It answers "Docky's read takes 40% of the screen" with measurements and the height budget |
| 05 | [Header, sender card and deal strip](05-header-sender-deal-strip.png) | The header in every state; the ⋯ menu; About this sender; the deal strip in Deals' stages; the phone header |
| 06 | [Docky's read, under the message](06-dockys-read.png) | The read in every state: full, capped, folded after a reply, a new read for a new message, reading, failed, flag off, scam. Also Quote anyway, where the view opens, and the phone |
| 07 | [The composer](07-composer.png) | Ready, editing, the steer chips, Ask Docky, no draft, missing facts, sending with undo, sent and Next, not confirmed, failed, closed window, email, voice, folded |
| 08 | [Banners and the timeline](08-banners-and-timeline.png) | The five banners, one at a time and in a fixed order; Record deal and Mark paid from a banner; system lines; voice, email, story, share and unsupported messages; long conversations |
| 09 | [Comments and Check](09-comments-and-check.png) | A keyword comment opens in the reading pane, with the 7-day limit. Check sorts one card at a time with fixed keys |
| 10 | [Flows and motion](10-flows-and-motion.png) | Storyboards: send and Next; undo and offline; record from a banner; closed window; new messages; the read through a reply; Check. Plus the motion table |
| 11 | [Phone](11-phone.png) | The list, search, filter sheet, long-press, a conversation from opening to sent, the ⋯ sheet, Record a deal full screen, and the desktop-to-phone table |
| 12 | [Foundations](12-foundations.png) | Colour meanings, time left, words to use and avoid, money and dates, keys, widths, the height budget, and the rules to build as functions |

## Audit

This is what the built Inbox does today, with every preview on, and what changes.

| Part | Found | Fix (sheet) |
|---|---|---|
| Docky's read | Pinned open above the conversation, 106 to 262 px tall: up to 34% of a 1366 × 768 window. On Monsoon Athletica it cut off the message it reads. | The read sits under the message it reads (`DealReadDto.messageId`) and scrolls with it. Three columns of at most 3 items each. 149 px full, about 210 px at most, 41 px folded. Only a recorded deal pins anything: the 44 px strip (04 · B, 06 · B1–B4, 12 · E) |
| Docky's read | "Your reply asks" stayed unticked after the reply went (PeakFuel) | After a reply the read folds to one line that says what the reply covered, such as "Your reply asked all 3" (06 · B4–B5) |
| Deal in a conversation | An agreed deal had two cards (Founders), so the same session could be ticked in two places | One deal strip in Deals' pill and words, with a date chip and one Mark done. A "Deal recorded" line in the timeline (05 · D1–D5) |
| Record deal | It appeared twice (header and Brightleaf's banner), and still said Record deal after a deal existed | The banner keeps the one green Record ₹75,000 deal. The header's button stays neutral. Once a deal exists the header says Open deal, and "Record another deal" moves into ⋯ (05 · A6–A7, B1) |
| Closed reply window | Said three times (pill, follow-up banner, composer card), while the row said "Review draft" | Said once, in the header pill. The composer offers Copy and open Instagram, then I sent it in Instagram. The row says Reply from Instagram (03 · B12, 07 · E1–E2) |
| Drafted rows | A chip plus a ✎ Draft mark | A pencil chip and no mark (03 · B6) |
| Orange | Timers were orange at any time left, and Comments' "3 hours left" was red | Grey over 6 h, warm (docky ink) at 6 h or less, red only in the last hour. Same rule in the row, the header and Comments (03, 12 · B) |
| Check rows | A chip plus a "Check this" link; scam rows had two red pills | One violet chip. A scam row has one red chip and red text in place of the worth (03 · B10–B11) |
| Desk reading pane | Empty at `/inbox`, though DESIGN.md says to open the top conversation | Opens the top conversation (04) |
| Comments on desks | The reply was squeezed into the list while the reading pane sat empty | The comment opens in the reading pane with the normal composer (09 · A1) |
| Comments past 7 days | Listed in full under "Too late to reply privately", one dead row each | One line under the list ("1 comment is past 7 days · Show"), with the reason; Clear stays (09 · A1, A3) |
| Comments on phones | Slide to send privately | The shared Approve & send privately button, behind the same 5 s Sending bar (09 · A7) |
| No draft | A dashed box | A solid inset well with Ask Docky for a draft (07 · C1) |
| Phone header | Record deal was an icon only | A labelled Record button (05 · E1, 11 · B1) |
| Close conversation | Red, as if destructive | Neutral, with Undo: it can be reopened (05 · B1) |
| New messages | The list only updated after an action or a reload | Refresh every 60 s and on focus. New rows wait behind "N new · Show", so the list never moves under the pointer (01, 10 · C1) |
| Payment messages | A message saying money was sent offered nothing on a deal with an invoice | "₹X from them looks paid" with Mark paid, using Deals' Mark paid dialog with TDS (08 · A2–A5) |
| Deal stamp | "Sale recorded" was green for a deal that hadn't paid | A grey "Deal recorded" line. Green is only for Marked paid (08 · B2) |
| Follow-up banner | The live nudge said "Generate a draft when you're ready" | Docky drafts the follow-up when it's due. The banner says "Quiet for 3 days" with Skip this follow-up (08 · A8) |
| Creator picker | Clipped its first face | Three faces at 22 px (01) |
| Check keys | U undid a choice while Z undid everywhere else; N opened a label menu | Z is the one undo key. Every label is on the card with a number key (09 · B4, 12 · D1) |

## Rules to build from

1. **Groups in Needs you.** "Big ones" first: rows whose worth is above your lowest active brand offer. "Everything else" after them. Biggest first inside each group. Group sums add the low end of each range and round down, with "+" meaning at least. ₹6.35L shows as ₹6.3L+ (01 · A1, 12 · C2).
2. **Every conversation is in exactly one view.** The four tabs are Needs you, Follow-ups, Check and Comments. Waiting and Closed sit behind the filter. Comments shows only when keywords are set and `commentLeads` is on.
3. **A row has three lines.** Who and when; what they said and the worth; Docky's next step and at most one status mark. A mark that repeats the next step is left out (03).
4. **Time left.** It is Instagram's clock: 24 h after their last message, or 7 days with the human-agent tag. Comments allow one private reply within 7 days of the comment. Email has no clock.
   - The pill is grey over 6 h, warm at 6 h or less, and red in the last hour. Values round down.
   - The row shows the clock only under 6 h. The header always shows it while there's something to send (12 · B).
5. **Docky's read.**
   - It sits under the message it reads and is never pinned.
   - Three columns, at most 3 items each, then "N more".
   - After your reply it folds to one line that says what the reply covered.
   - A new money message gets a new read under it; older reads stay folded above.
   - The view opens at the start of their latest message (06).
6. **Pinned height.** Only the header (68 px) and, once a deal exists, the deal strip (44 px) are pinned above the messages. With the composer (233 px) that's 345 px, under half of a 768 px window. At 720 px tall and below, the composer folds to one line while you scroll up (04 · C, 12 · E).
7. **One banner at a time.** First match wins:
   1. Looks paid (`paymentDetection`).
   2. Paid through your link.
   3. Sounds like a yes.
   4. Reads like an approval (`brandReview`).
   5. Quiet for N days.

   A closed window gets no banner. Each banner's buttons say what they do and include the amount ("Record ₹75,000 deal", "Record ₹24,000 sale") (08 · A9).
8. **Nothing sends without a person.**
   - Approve & send (Ctrl ↵) starts the undo window: 5 s by default, 10 or 20 s in Settings.
   - Undo or Z puts the draft back.
   - Closing the page, going offline or switching creator cancels the send. Sends are never queued.
   - If Instagram doesn't confirm, it says "Approval recorded" in amber. The idempotency key prevents a second send (07 · D).
9. **No auto-advance.** After a send the stamp names who it went to. Next (or J) opens the conversation it names. Nothing moves on by itself (07 · D2, 10 · A1).
10. **The list never reorders under the pointer.** New messages wait behind "N new · Show". Show slides rows into place and tints the new one for 2 s. In the open conversation a new message joins the timeline, and your draft is untouched (10 · C1).
11. **Colour means one thing.**
    - Emerald: money going on the books or arriving (Record deal, Record sale, Mark paid, Marked paid). Never a worth range.
    - Amber: waiting or late.
    - Violet: Check and brand approvals.
    - Red: the last hour, a possible scam, or a failed send. Never for closing a conversation or for late money.
    - Docky's colours: only what Docky wrote (12 · A).
12. **Money** is integer paise. Exact amounts use Indian grouping (₹1,50,000). Worth uses ranges (₹80K–₹1.5L). GST is shown as "+ GST" next to the fee, with exact totals. TDS is shown as held and added back: ₹64,800 + ₹6,000 TDS = ₹70,800 (12 · C2).
13. **Check never sends anything.**
    - Docky's guess is the big button (Y). The other labels keep fixed keys 1–7, and 8 means Not sure, skip.
    - Every choice can be undone with Z.
    - At the end there's All sorted, or Left for later with Review skipped (09 · B).
14. **Comments.** A comment gets one private reply, drafted from the offer the keyword names, and sent with Approve & send privately. Once 7 days have passed, it says "Too late to reply privately" and offers Open post in Instagram (09 · A).
15. **Phone.** The list and the conversation are separate screens, and a conversation hides the tab bar. Every popover becomes a bottom sheet, and Record a deal is full screen. Long-press a row for its menu. There are no swipe actions and no slide-to-send (11).
16. **Words.** Use one name per thing, as in 12 · C1. Examples: Approve & send, Ask Docky for a draft, Docky's read, Move to waiting, Close conversation, Deal recorded, Mark paid.

## Motion

These are the tokens already in `globals.css` (10 · D).

| What | Duration | Ease | Reduced motion |
|---|---|---|---|
| Button press | 140 ms | `--ease-dd-out` | No scale |
| Banner in or out, a pill appearing, the next conversation fading in | 140 ms; height 340 ms | `--ease-dd-standard` | Fade only |
| Sending bar | Fades in over 140 ms, then drains over the undo window | linear | The seconds count down; the bar stays still |
| Sent stamp, system line, Deal recorded | 520 ms | `--ease-dd-spring` | Fade 140 ms |
| A row leaving the list; rows after Show | 340 ms | `--ease-dd-standard` | Fade, or appear in place |
| Sheets (Record a deal, phone sheets); a Check card | 340 ms | `--ease-dd-sheet` | Fade or cross-fade |
| Dialogs (Mark paid) | 140 ms, scale from 98% | `--ease-dd-out` | Fade |
| Docky's read folding or opening | 340 ms | `--ease-dd-standard` | Instant |

## Data the design needs

| Need | Exists today? | Proposal |
|---|---|---|
| The read under its message | `DealReadDto.messageId` | None: render the read by it |
| Earlier reads, folded above a newer one (06 · B6) | No: one `dealRead` per thread, for the newest money message | Keep reads per message (`dealReads: DealReadDto[]`, newest last), or keep only the summary line of earlier reads |
| What your reply covered ("Your reply asked all 3") | No | When Docky drafts, record which asks the draft covers; recheck an edited reply by matching. `readState(read, replies)` reads it |
| Approved but not confirmed | `SendResponse.status: "unknown"` | None (07 · D3) |
| The post a comment is on: caption, thumbnail, posted date, open comments | Only `mediaUrl` | Read the media's caption, timestamp and thumbnail when the comment arrives. Until then show "Your reel" with Open post |
| Comments past 7 days | Yes: the API returns them, and `isExpiredLead` finds them from `replyBy` | None: count them on the web |
| Story replies, shared reels, unsupported messages | `MessageSource` has story and reel; nothing for stickers and other unsupported kinds | Add a message kind, or a label for unsupported messages, so the timeline never shows a blank bubble (08 · B5–B7) |
| I sent it in Instagram | Copy works; there's no "I sent it" | Move to waiting plus a system line. If Instagram's message echoes are synced, the reply also appears on its own as "Sent in Instagram" |
| Banner signals | `dealSignal`, `nudgeDue` and payment hints exist. Nothing reads a brand message as an approval | Add `approvalSignal` to core (approval words in their newest message, on a deal with a piece with the brand, negations excluded). Then `bannerFor` picks one banner, in the order in rule 7 |
| Demo: TeaLeaf's payment message | No TeaLeaf conversation | Add one with "We've released ₹64,800 today: ₹70,800 less ₹6,000 TDS" (08 · A3) |
| Demo: Pune Run Expo conversation | Agreed on a call; no conversation | Add a conversation with Riya ending "Reel 2 looks great! Go ahead and post it on Saturday 🙌" for the approval banner (08 · A7) |
| Demo: Lumen Skincare | Its minimum (₹1.2L) contradicts its stated budget, and its dates are fixed to December | Budget ₹1,20,000–₹1,50,000 and dates relative to "now" (06 · B8, 07 · E3) |
| Demo dates in message text | Fixed strings ("the 12th", "next week") go stale | Write dates in demo messages relative to the demo clock |

## Flags

| Part | Flag | When it's off |
|---|---|---|
| Comments tab, comment rows, comment replies | `commentLeads` (`META_COMMENTS_ENABLED`) | Three tabs (02 · B1) |
| Docky's read under messages | `dealRead` | Rows and About this sender keep the label and worth (06 · B11) |
| The deal strip's stages, to-dos, Mark done, Open deal | `dealsWorkspace` | A recorded deal shows one quiet line with See in Revenue (05 · D6) |
| "With the brand" in the strip; Reads like an approval | `brandReview` | Gone |
| "₹X looks paid" with Mark paid | `paymentDetection` | Gone; Paid through your link stays |
| The 7-day human-agent window | `humanAgent` | The clock counts 24 h, then Window closed |
| Invoice number and Remind in the strip; invoice notes in the composer | `invoices` | The strip shows the stage and date only |
| Connect opens the Instagram Tester checklist | `instagramOpenAccess` | (02 · A1) |

With every optional flag off the Inbox is still whole: three tabs, rows, a conversation with banners for yes, paid-by-link and quiet, the composer, and Record deal.

## Suggested build order

The build should run in four phases, each with its own checks and screenshots.

1. **Rules as functions, with tests:**
   - `inboxGroups`, `nextStep`, `replyClock`, `bannerFor`, `readState`, `nextConversation` and `formatWorthSum` (12 · F), with the demo world's numbers;
   - the demo data fixes listed above;
   - the 60 s refresh with "N new · Show".
2. **The list:**
   - tabs, filter, search and the creator picker (01);
   - page states (02);
   - the row and its 21 states (03);
   - Check's one-at-a-time sort (09 · B).
3. **The conversation:**
   - the header, ⋯, About this sender and the deal strip (05);
   - Docky's read under the message (06);
   - the composer from ready to sent, including the closed window (07);
   - banners and the timeline (08);
   - comments in the reading pane (09 · A).
4. **Phone and motion:**
   - the phone screens and sheets (11);
   - motion and reduced motion (10);
   - tests for both states of every flag in the table above.

The Deals plan's strip, stage pills and Mark paid dialog should land first, because the Inbox reuses them.

## Decisions (taken as recommended, 17 December)

The user asked to go with the recommendations. They are drawn that way on the sheets; any of them can be overruled.

1. **No auto-advance after a send.** The stamp shows where the reply went, and Next names where you're going. People need to see that it went.
2. **Docky's read is never pinned.** It sits under its message, is capped at 3 items per column, and folds after a reply. Only a recorded deal pins a 44 px strip.
3. **One banner at a time**, in a fixed order. The rest wait, so nothing stacks.
4. **Green only for money going on the books or arriving.** "Deal recorded" is grey; "Marked paid" is green.
5. **Buttons say the amount** ("Record ₹75,000 deal", "Record ₹24,000 sale", "Don't record"). They don't use bare verbs.
6. **Comments open in the reading pane.** Slide-to-send becomes Approve & send privately. Comments past 7 days fold into one line.
7. **Missing facts stay blank in the draft** ("[your fee for a 90-minute team workshop]"). Docky never guesses a price.
8. **A promise isn't a payment.** "Sending the advance today" gets no Mark paid. Only "sent" or "paid" wording does, and you still confirm it.
9. **Check uses Z to undo,** like everywhere else. Every label is on the card with its number.
10. **Phones get long-press menus, not swipe actions.** People scroll lists fast, and a swipe can fire by accident.

**Also found:** the Today design guide gives a 10 s default undo window. The app's default is 5 s (`apps/web/src/lib/ui-prefs.ts`). This guide uses 5 s. The Today README and plan now say 5 s; Today's sheets 02, 04, 06, 08 and 09 were redrawn with 5 s on 18 December.
