# Revenue design guide (18 December 2026)

This guide covers Revenue in twelve sheets: `/ledger` By month, and Year and tax. The sheets show every part and state, every money action and flow, the phone layout and the rules under them. Build Revenue from this guide, the way Deals, Today and Inbox are built from theirs ([Deals](../2026-12-17-deals-design-guide/README.md), [Today](../2026-12-17-today-design-guide/README.md), [Inbox](../2026-12-17-inbox-design-guide/README.md)).

It draws direction A, Statement, chosen on 18 December ([audit](../2026-12-18-revenue-audit.md)), with the audit's recommendations taken:

- This week and Coaching and courses move off Revenue.
- The figures band is dark.
- Record a deal is an outline button.
- Ledger rows and the year report gain `counterpartyName`.

The source scripts are in `D:\code\.tools\tmp\mockups\revenue-guide\gNN.cjs`, built with the `screen-design-guide` kit on the approved mockup's modules (`..\revenue\rkit.cjs`, `ra.cjs`, `ra2.cjs`). All data is the demo world as of Friday 18 December 2026, 2:20 pm IST, in FY 2026–27.

## The sheets

| # | Sheet | What it settles |
|---|---|---|
| 01 | [Revenue, part by part](01-part-by-part.png) | The desk with 14 numbered pins, each pointing to the sheet that draws it; where a 1366 × 768 screen ends; before → after for every part |
| 02 | [Page states](02-page-states.png) | First run, a quiet month, a busy month, a past month, one creator, nothing owed, loading, couldn't load, offline; the header's states and the creator picker; each flag off |
| 03 | [Figures band and charts](03-band-and-charts.png) | The four tiles in every state (up, down, first month, ₹0, goal on pace, behind, passed, unset, one creator, past month, owed, average, loading); Earned by month; Where it came from; how each figure is worked out |
| 04 | [Owed to you](04-owed.png) | The row's columns; one deal's life from agreed to paid; every status; the order rule; the totals line; part payments, two invoices, deals agreed outside DealDock; empty and many |
| 05 | [Sales](05-sales.png) | The columns; hover and selected; the ⋯ menu; Edit sale; Delete with Undo, and deleting an invoice's sale; sort, filter, search and many sales |
| 06 | [Brands and clients](06-brands-and-clients.png) | Shares and Paid within; the Not tracked rule; a brand's sheet; the year's top list; sort; empty |
| 07 | [Side sheet](07-side-sheet.png) | One sheet for every row: looks paid, late, agreed, a sale, part paid, two invoices, loading, couldn't load; its one filled button; links, keys, offline and phone |
| 08 | [Money actions](08-money-actions.png) | Mark paid (match, less, more, no invoice); Docky's finds and Not this payment?; Remind with its three tones; Create invoice; Record a deal (paid or owed); Monthly goal; Export |
| 09 | [Year and tax](09-year-and-tax.png) | The FY page; presets, Months… and the range error; By month, Invoices and Brands and clients tables; gifted deals; the note for the accountant; the CSV; loading, error and the flag off |
| 10 | [Flows and motion](10-flows-and-motion.png) | Storyboards: Mark paid from Docky's find to the sale; delete and Undo; a bar click opening November; Remind all the way to sending in Inbox. Plus the motion table |
| 11 | [Phone](11-phone.png) | 390 px: the top, Owed and Sales as rows, a row's sheet, Mark paid and ⋯ as bottom sheets, Year and tax, first run, offline; the desk-to-phone rules |
| 12 | [Foundations](12-foundations.png) | Colour meanings and tokens (one missing), type, numbers and dates, words to use and avoid, the rules to build as functions, icons, keyboard and screen readers |

## Audit

What Revenue does today (`/ledger` in the demo, every preview on), and what changes. Sheet 01 · B draws the before and after.

| Part | Found | Fix (sheet) |
|---|---|---|
| Names | Owed says Pune Run Expo; Sales says @punerunexpo; the year report has handles only | Names on every row and tab, the handle second. `counterpartyName` joins ledger rows and `byBrand` (01 · B, 04 · A, 06) |
| Mark paid | Two filled emerald buttons on one page | One filled Mark paid per page, on the first row Docky thinks is paid. Every other Mark paid is outline (04 · C, 12 · E) |
| Gifted deals | Nomad Loop sat in Owed at ₹0 with Create invoice | A deal with no fee never shows in Owed. Year and tax lists gifts apart (04 · D, 09 · D) |
| Owed total | One number mixing totals with GST and fees without it | Every amount says "with GST" or "fee"; the totals line splits invoiced and agreed (04 · E, 03 · C) |
| Opening a row | The name opened the conversation | The whole row opens its side sheet. Open deal and Open conversation are in the sheet and in ⋯ (07) |
| Off-topic parts | This week (reply speed) and Coaching and courses (lead stages) | Both moved to the Inbox (decision 1). Revenue keeps money only (01 · B) |
| Month | Month pills and a 6-month chart both chose the month | One stepper. The chart's bars also open a month (02 · B, 03 · E, 10 · C) |
| Goal | A ring showing 81% with no label | "81% of ₹4,00,000", a bar and the pace (03 · B) |
| Exports | Export CSV and Export for your accountant, unnamed | One export, named for what's on screen: Export December CSV, Export FY 2026–27 CSV (08 · G) |
| Sale rows | A pencil and a bin on every row | A ⋯ menu; Delete sale is red text, with 5 s Undo and no dialog (05 · C, E) |
| By brand | Coaching clients under "By brand"; a column of dashes | "Brands and clients"; Paid within, or "Not tracked" (06) |
| Title and header | An H1 repeating the top bar; Record a deal was emerald | No H1 on the desk (phones keep it). Record a deal is outline, because it records no money until you say it arrived (01, 08 · E) |
| Goal sheet | Save goal was emerald, though a goal records no money | Save goal is ink (08 · F) |
| Demo dates | Sales after today were clamped to Fri 18 Dec | Every sale keeps its own date and weekday (02, 05) |

Checked across all twelve sheets on 18 December:

- Every weekday matches its date: 109 date strings, plus the sale rows' data.
- Every sum adds up: GST at 18%, TDS at 10% of the fee, the band before and after Pune Run Expo is paid, month and year totals, and shares rounded to 100.
- Each action has one name everywhere. Copy text became Copy reminder on 08 and 10; Open in Deals on a brand's sheet became See all TeaLeaf deals; sheet 06's year table now counts 6 months, as 09 does.

## Rules to build from

Each rule is a pure function with tests on both sides (12 · E).

1. **Earned** is fees without GST, from sales you confirmed, counted on the day the money arrived, in the workspace's time zone. TDS a payer held counts as earned. GST never does. Products kept from gifted deals don't count.
2. **Owed to you** lists open deals (agreed or invoiced) whose `dealOwedMinor` is above 0, as of today. That's one row per deal. Gifted deals never appear. Every amount says "with GST" (invoiced) or "fee" (agreed, not invoiced). On a past month the tab reads "Owed to you today".
3. **Owed order, first match wins:**
   1. Looks paid, biggest first.
   2. Late, most days first.
   3. Sent, soonest due first; due today leads.
   4. Invoice drafts.
   5. Agreed, not invoiced.
4. **Status words:** Agreed · Invoice draft · Sent · due in N days · Due today · N days late · Part paid. Late is amber, never red.
5. **One filled button per page.** It's the emerald Mark paid on the first looks-paid row. With nothing looking paid, no button is filled. In a side sheet the filled button is the next step: emerald only when Docky backs Mark paid, otherwise ink (Remind, Create invoice).
6. **Record a deal** is outline in the header. In its sheet the button is emerald when the money already arrived (it records a sale) and ink when it's still owed. Save goal is ink.
7. **The first tab:** Owed to you when something is owed and the current month is on screen; otherwise Sales. Past months open Sales.
8. **Band tile 2:**
   - the goal, for the current month with all creators;
   - "Of all creators", with one creator picked;
   - Biggest sale, on a past month, because goal history isn't kept.
9. **The month stepper:** › is off on the current month. ‹ is off before the first month with a sale (July 2026 in the demo).
10. **Mark paid always asks first,** filled from the bank email when Docky read one.
    - Less than the invoice: Record ₹X, and the rest stays owed (Part paid), unless you choose to close the invoice.
    - More than the invoice: the button waits until the numbers fit.
    - The fee part of a payment is in proportion to the invoice, in integer paise, rounded down.
11. **Reminders never send from Revenue.**
    - Remind drafts the reminder in the conversation, or copies it when there's no conversation.
    - The tone follows days late: Gentle 1–6, Firm 7–20, Final 21+ (`reminderTone`).
    - Remind again appears 3 days after the last reminder. A payment restarts the clock.
12. **Delete sale** has no dialog: the row fades, a toast offers Undo for 5 s, then it's final. Deleting the sale of an invoice reopens that invoice.
13. **Undo** reverses every number it changed: band, tabs, rows and chart.
14. **Money counts up only when money changed** (Mark paid, Undo, Record a deal). Changing month, tab or creator cross-fades.
15. **Paid within** comes from the invoice date, or the deal's agreed date when there's no invoice. When neither is known it says "Not tracked", never a dash.
16. **Export is one click,** named for the range on screen. CSV amounts are in rupees with 2 decimals, converted from paise at the end. Money everywhere else is integer minor units.
17. **Offline:** the last figures stay, with their time, and every write is off. Nothing is queued.
18. **Errors:** with a cached copy, the page stays and a toast offers Try again. Without one, a "Couldn't load Revenue" card.
19. **Numbers:**
    - Indian grouping.
    - Short form (₹5.6L) only on chart labels and the pace line.
    - The goal % is rounded down; change % to the nearest whole number; shares by largest remainder, so they add up to 100.
20. **Words:** see 12 · D. For example Earned (not income), Owed to you (not outstanding), Brand or client (not counterparty), Looks paid (not detected).

## Motion

These are the tokens already in `globals.css` (10 · E). Nothing new.

| What | Duration | Ease | Reduced motion |
|---|---|---|---|
| Press (buttons, tiles, bars, rows) | 140 ms | `--ease-dd-out` | No scale |
| Hover; month, tab, creator and Year and tax changes | 140 ms cross-fade | `--ease-dd-standard` | Instant |
| A paid row's 2 s pale-green hold, then folding out; a deleted row fading; Undo unfolding | 340 ms | `--ease-dd-standard` | Fade 140 ms |
| Side sheet, Mark paid and Not this payment? dialogs, toasts | 340 ms | `--ease-dd-sheet` | Fade 140 ms |
| Bars growing and the goal bar filling, first load only | 520 ms | `--ease-dd-out` | Drawn in place |
| Money count-up (band and tab totals) | 800 ms | `--ease-dd-out` | Values swap |
| Looks paid chip's face, once when a find arrives | once | `--ease-dd-spring` | None |
| Undo window | 5 s | | Same |

## Data the design needs

| Need | Exists today? | Proposal |
|---|---|---|
| Names on sales and in the year's brands | `DealDto.counterpartyName` exists. Ledger entries and `RevenueBrandRow` have the handle only | Add `counterpartyName` to ledger entries (and `DemoLedgerEntry`) and to `RevenueBrandRow`. Show the handle when it's null |
| Deal type per brand in the year table | `RevenueBrandRow` has no type | Add the brand's main `dealType` (most earned) |
| Paid within | `RevenueBrandRow.avgDaysToPay`; `DealDto.agreedAt` | None for the year. The month's Brands and clients tab needs the same average per brand for the month |
| By month: invoiced, GST and TDS per month (09 · C1) | `byMonth` has earned and sale count only; `tax` is for the whole range | Add `invoicedMinor`, `taxChargedMinor` and `tdsMinor` to each `byMonth` row |
| Invoices in a range (09 · C2) | Invoices hang off each deal (`DealDto.invoices`) | Build the list on the web from deals in the snapshot, or add `invoices` to `RevenueReportDto` |
| Invoice drafts and Sent | `InvoiceStatus` is `issued`, `paid` or `void` | Add `draft`, and a `sentAt` set when the invoice link goes out in a sent message or on Mark as sent in ⋯ (08 · D) |
| Reminded, and how often (04 · B) | `InvoiceDto.lastRemindedAt` (set when you mark that you reminded) | Set it when a payment-reminder draft is sent through the send route. Keep a count for "Reminded 3 times". Record "Reminder copied" with its date |
| Goal history | Only the current `monthlyGoalMinor` | Not kept (decision 9). Past months show Biggest sale |
| Gifted deals in a range, with the product (09 · D) | Gifted deals have a fee of 0; there's no product or value field | List them from deals with type and dates. A value field waits for the accountant (decision 7) |
| Docky's find on an owed row | `paymentDetection` hints exist | The row and sheet need the find's amount, TDS and source ("Bank email, 4h ago") |
| Demo world | Sales after today were clamped to 18 Dec; TeaLeaf has no conversation | Sales on their own dates (Fri 18, Thu 17, Wed 16, Sat 12, Tue 8, Thu 3, Thu 3). The demo owes: Pune Run Expo DM-…-003 ₹66,080, TeaLeaf DM-…-001 ₹70,800, Founders ₹50,000 fee |

## Flags

No new flag. Revenue follows the four that exist (02 · C):

| Part | Flag | When it's off |
|---|---|---|
| The By month / Year and tax switch, and all of sheet 09 | `revenueReports` (`FEATURE_REVENUE_REPORTS_ENABLED`, default off until a chartered accountant reviews it) | No switch. The header starts with the month. `GET /ledger/report` answers 404 `feature_disabled` (02 · C1, 09 · E) |
| Invoice column, invoice numbers, Create invoice, "with GST" | `invoices` | Owed amounts are fees. Late counts from the deal's due date. Create invoice becomes Mark paid (02 · C2) |
| Looks paid and Docky's evidence | `paymentDetection` | Rows show their real status. Late leads the order. No button is filled (02 · C3) |
| Open deal (⋯ and side sheet), the deal's pieces in the sheet, See all TeaLeaf deals | `dealsWorkspace` | Gone. Open conversation stays |

With every optional flag off, Revenue is still whole: the band, both charts, Owed to you (fees), Sales, Brands and clients, Mark paid, Remind, Record a deal, the goal and Export.

## Suggested build order

Four phases, each with its own checks and screenshots.

1. **Rules and data:**
   - the functions in 12 · E (`earnedMinor`, `owedDeals`, `compareOwed`, `owedStatus`, `canRemindAgain`, `defaultTab`, `secondTile`, `feePartMinor`, `filledAction`) with the demo world's numbers;
   - `counterpartyName` on ledger rows and `byBrand`, plus the other model changes above;
   - the demo dates fix;
   - the missing `--dd-hero-waiting` token.
2. **The page:**
   - the header, stepper and creator picker (02 · B);
   - the band (03 · A–D);
   - both charts (03 · E–F);
   - page states (02 · A);
   - the three tabs: Owed to you (04), Sales (05), Brands and clients (06).
3. **Actions:**
   - the side sheet (07);
   - Mark paid, Not this payment?, Remind, Create invoice, Record a deal, Monthly goal, Export (08);
   - delete with Undo (05 · E);
   - Year and tax behind `revenueReports` (09).
4. **Phone, motion and flags:**
   - the phone (11);
   - motion and reduced motion (10);
   - tests for both states of each flag in the table above.

The Deals build's Mark paid dialog and the Inbox composer's reminder draft come first, because Revenue reuses them.

## Decisions

Taken as recommended on 18 December. The sheets draw them; any can be overruled.

1. **This week and Coaching and courses** move off Revenue, both to the Inbox (settled 20 Dec 2026): reply speed is one line under "All caught up", and lead stages are a row in the Inbox's filter, "Coaching and courses". Stages were first meant for Deals, but they belong to conversations, every stage opens the Inbox, and Deals can be switched off.
2. **The figures band is dark,** like Today's money card. Green there means money that arrived.
3. **Record a deal is an outline button** in the header. It's emerald only inside its sheet, when the money already arrived.
4. **`counterpartyName`** joins ledger rows and the year report, as part of the build.

Taken as recommended on 19 December:

5. **Short payments.** When less arrives than the invoice, the rest stays owed (Part paid) unless you choose to close the invoice. Writing off money is a choice you make on purpose (08 · A2).
6. **TDS counts in Earned.** Tax a payer held is earned, and Year and tax shows it on its own line to claim. This is already the app's rule ("received plus TDS, minus tax"). The chartered accountant confirms it in the review that pending.md lists before `revenueReports` is turned on.
7. **Gifted products have no value field yet.** Year and tax lists gifts with the product and date only. Whether section 194R needs a value is for the same accountant review; pending.md already names "barter value and its TDS under section 194R" as not built.
8. **Invoice drafts and Sent join the model.** Add `draft` to `InvoiceStatus` and a `sentAt`, set when the invoice link goes out in a sent message or on Mark as sent in ⋯. "Sent · due in 13 days" tells you to wait rather than chase (08 · D).
9. **No goal history.** A past month shows its biggest sale in that tile, which needs no new data (03 · B7).
