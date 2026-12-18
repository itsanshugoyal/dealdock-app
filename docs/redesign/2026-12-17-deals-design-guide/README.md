# Deals design guide (17 December 2026)

This is the reference for building the Deals home and the opened deal. It has 13 sheets. Each one shows a part of the product in every state it can be in, with the rules for it written on the sheet. The opened deal is the polished design from [the audit, §14](../2026-12-16-deals-audit.md), with the two fixes from §15. Everything sits behind the `dealsWorkspace` flag.

Status: design only. No app code has changed.

## The sheets

| # | Sheet | What it settles |
| --- | --- | --- |
| 01 | [Deals home: list](01-deals-home-list.png) | One card for the figures. Needs you rows with date chips and covers. The money column reads "paid of total, with GST". Group totals. |
| 02 | [Deals home: board](02-deals-home-board.png) | Pieces in five columns. Card buttons use the deal page's words. An empty column is a drop zone. |
| 03 | [Deals home: calendar](03-deals-home-calendar.png) | A month of drafts, go-lives, results and money. Docky's chip is solid. Reel deadlines say "deadline". |
| 04 | [Home states](04-deals-home-states.png) | First run, a quiet day, search, filter, sort, creator picker, loading, errors, row hover, week view and "+2 more". |
| 05 | [Recording and changing a deal](05-recording-and-changing-a-deal.png) | The Record a deal sheet: pieces as rows, the money worked out, terms with "Not agreed". Docky prefill, errors, the saved row, Add a piece, the deal and piece menus, Cancel deal. |
| 06 | [The opened deal](06-opened-deal.png) | The final page with numbered parts. Each number points to the sheet that shows its states. |
| 07 | [A deal's life](07-deal-lifecycle.png) | The eight deal pills, which to-do leads Next up, and twelve moments from recorded to paid, including Docky's guess and a cancellation. |
| 08 | [Pieces](08-pieces.png) | Switcher segments, more than four pieces, steppers by kind, the facts line, tab labels, and every state of Brand review, Before you post and Results. |
| 09 | [Money](09-money.png) | The money fact in ten states, invoice rows in nine, the totals line, money without invoices, and these actions: invoice menu, create, remind, Mark paid (match, short, not this), void. |
| 10 | [Terms, Docky, details, history](10-terms-docky-details-history.png) | What was agreed, what "+ Add" and "Ask Riya" do, Docky's card states, details and their edit mode, link a conversation, history filters and notes. |
| 11 | [Flows and motion](11-flows-and-motion.png) | Storyboards for approve (brand page and by hand), share a draft, Mark paid, scroll and jump, switch piece, send results, Docky finds the post, and Pitch again. Then the motion table. |
| 12 | [Phone](12-phone.png) | List, calendar, deal top, pieces, money and terms, details and history, Docky as a sheet, and Ask Riya as a sheet. |
| 13 | [Foundations](13-foundations.png) | What each colour means, the stage table, type, spacing, radius, elevation, shared components, icons, copy, data rules, keyboard and access, and breakpoints. |

The opened deal on its own, full size: [deals-opened.png](../2026-12-17-deals-opened-final/deals-opened.png). The in-use sheet: [deals-opened-in-use.png](../2026-12-17-deals-opened-final/deals-opened-in-use.png).

## Audit: the Deals home (list)

| Part | Found | Fixed in 01 |
| --- | --- | --- |
| Figures | Four separate cards, as loud as Needs you | One card with four cells. Owed shows what's late. |
| "Paid in December" | Read as cash in, but counted fees | "Earned in December · fees only" |
| Money column | Mixed revenue (₹24,000) with totals that include GST (₹94,400) | "₹28,320 of ₹94,400" everywhere, headed "Paid of total, with GST" |
| TeaLeaf's stage | "Waiting for payment" for a late invoice | "Payment late", in amber |
| Needs you | No dates, no way to tell the reels apart | Date chips, covers, one button per row |
| Coming up | "Reel 2 due" clashed with "goes live" | "Reel 2 deadline · in the contract" |
| Docky in the calendar | Dashed chips | Solid orange chips |
| Paid group | No total | "Earned ₹1,35,000 this year · fees only" |
| Board card | "Approved" here, "Brand approved" on the deal | "Brand approved" on both |

## Audit: the opened deal, part by part

| Part | Found | Decision |
| --- | --- | --- |
| Deal card, money | A dotted outline showed Docky's guess on the bar | Removed. The bar shows only what's confirmed. Docky's guess is a solid orange "Looks paid" chip. |
| What was agreed | The copy buttons on each open term didn't say what they did | Each open term has "+ Add", which records it in place. One "Ask Riya" button writes a single question covering every open term, for you to copy. |
| Next up | Docky's finds could compete with your to-dos | Next up holds only your to-dos. Docky's finds stay in his card, so Mark paid appears once. There's a fixed order for what leads (07, A2). |
| Pieces | The selected piece used a pointer arrow | A raised white segment, with the stage dot and the next date |
| Piece facts | "Due Mon 21" read like a clash with "goes live Sat 19" | "Contract deadline Mon 21 Dec" |
| Money | Revenue and GST figures were mixed | Totals line: deal, TDS held, reached your bank, counted as revenue (fee only) |
| Docky's bank find | ₹66,080 "credited" contradicted the TDS rule | The bank shows ₹60,480, and Docky explains it: + ₹5,600 TDS = the invoice |
| Void | Always on show in red | Only in the invoice's ⋯ menu, with a dialog |
| Details | Deal types invented in an earlier draft | Uses the existing types: Brand deal, Coaching, Course, Other. Gifted is a deal with no fee (09, A10). |

## Rules to build from

**The deal pill is worked out, never typed** (07, A). Late money beats everything. While a piece is still in progress, the pill shows the most urgent piece's stage. Once every piece is done, it shows the money's state. Cancelled is set by you. This is derived on the web from the deliverables, reviews and invoices. `DealStage` stays as it is.

**Which to-do leads Next up** (07, A2). The first match wins:

1. Payment late
2. Due today or overdue on a piece
3. The brand asked for changes
4. An approval that blocks a post in the next 3 days
5. Approved and posting soon
6. An invoice the terms say to create
7. The next dated step
8. Nothing to do: say what happens next, and offer one useful action

Ties go to the earlier date. At most 3 rows show.

**Which piece and tab open first.** The open piece is the one the lead to-do is about. Its tab follows its stage:

- Brand review while the piece is with the brand
- Before you post once it's approved
- Results once it's live

The URL keeps `?piece=&tab=`.

**Colour** (13, A): green is money that arrived, amber needs you, violet is the brand, blue is ready to post, orange is Docky, and red is for destructive actions only. No dashed or dotted lines in figures.

**Words** (13, F1): "paid of total, with GST"; "earned" means fees only; "Contract deadline"; "Payment late"; "Not agreed"; "Copy message · DealDock never sends it".

**Money** (13, F2):

- Amounts are stored in paise.
- GST is 18% of the fee: CGST + SGST within a state, IGST across states.
- TDS is worked out on the fee. Bank amount = invoice − TDS.
- Revenue is the fee part of a payment, counted on the day it's paid.
- Invoice numbers are never reused.

**Nothing sends.** Review links, invoices, reminders, results and questions are copied by you. If the deal has a conversation, they become drafts there for a person to approve and send.

## Motion (11, F)

Motion uses the tokens already in `globals.css`:

- Press and cross-fade: 140 ms
- Sheet, toast, folded header and a row leaving: 340 ms
- Money bar fill and the Paid stamp: 520 ms

Every change happens in place first, then a toast confirms it. Undo lasts 10 s for approve, Mark paid, Mark sent, link a post and Not this. Void and Cancel have no Undo, because they ask first in a dialog. Reduced motion turns slides into fades.

## Data the design needs

These are already in the model: usage and its end date, exclusivity and its end date, `revisionsIncluded`, `advancePercent`, `paymentDays`, `receivedMinor` and `tdsMinor` on deals and invoices, `voidedAt`, review links, and the gifting fields in the brief.

New, on top of what §11 of the audit already lists (pieces split at record time, ticks per piece, caption, thumbnail and length, `atSeconds` on notes, `resultsDueDays`, `collabPost`):

| Need | For | Sheet |
| --- | --- | --- |
| A part payment on an invoice: an amount, TDS and a date, with the invoice staying open | "Only part arrived" | 09, A7, B6 and E2 |
| A private reason when you void an invoice or cancel a deal | The void and cancel dialogs, and History | 05, C4; 09, F1 |
| How an approval arrived when you mark it yourself: chat, call or email | "Mark Reel 2 approved?" | 11, A2 |
| A "no limit" value for revisions, separate from "not agreed" | The Revisions popover | 10, A7 |
| An optional extra fee for usage rights | The Usage rights popover | 10, A3 |
| Dated notes in History (today there's one `notes` field) | Writing a note | 10, D2 and D3 |
| A "reminded" event on an invoice | Mark reminded | 09, D4 |

Everything stays behind `dealsWorkspace`. Some parts also need their own flag:

- Docky's reads: `dealRead`, `postDetection` and `paymentDetection`
- The brand page: `brandReview`
- Invoices: `invoices`

A flag that's off hides its part completely, and the API answers `404 feature_disabled`. Tests cover both states.

## Suggested build order

1. **Shared parts:** the deal card, the segmented switcher, the toast with Undo, and the sheet and dialog patterns, all on the existing tokens.
2. **The rules as pure functions in core, with tests:** the deal pill, the order of Next up, and the first piece and tab.
3. **The opened deal page:** layout and folded header with the data that exists today (06).
4. **Pieces:** tabs and their states (08).
5. **Money:** Mark paid with the TDS check, void, create and remind (09).
6. **The rest of the page:** terms with Add and Ask Riya, Docky's card, details and history (10).
7. **The home:** list, board and calendar polish, and the Record a deal sheet (01–05).
8. **Phone and motion:** the phone layout and a motion pass (11, 12). Then test with each flag on and off.

## Decisions (answered 17 December)

1. **This guide is the design to build.** The implementation plan is [docs/superpowers/plans/2026-12-17-deals-redesign.md](../../superpowers/plans/2026-12-17-deals-redesign.md).
2. **Part payments are built now.** "Only part arrived" records a payment on the invoice (amount, TDS, date) and leaves it open, so an invoice can hold several payments.
3. **History holds many dated notes.** You left this to me. Every note is its own dated entry, so you can see when you learned something. The private note in Details (the deal's existing `terms.notes`) stays as it is: it describes the deal, while History notes record what happened and when.
4. **Revisions offer "No limit"**, next to 1, 2 and 3. It is stored apart from "not agreed".
