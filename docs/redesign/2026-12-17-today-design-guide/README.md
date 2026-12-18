# Today design guide (17 December 2026)

Everything Today can show, in eleven sheets: every part, every state, every flow, the phone and tablet layouts, and the rules under them. This is the design to build from, the same way the [Deals design guide](../2026-12-17-deals-design-guide/README.md) is for Deals. It keeps Today's current layout (design v4, the "Crisp workspace") and brings in the Deals patterns and data where Today shows the same things. The source scripts are in `D:\code\.tools\tmp\mockups\today-guide\gNN.cjs`, built with the `screen-design-guide` kit. All data is the demo workspace as of Wednesday 16 December 2026, 9:47 pm.

## The sheets

| # | Sheet | What it settles |
|---|---|---|
| 01 | [Today, part by part](01-today-part-by-part.png) | The whole desk page with this guide's fixes, each part numbered and mapped to its sheet |
| 02 | [Page states and options](02-page-states-and-options.png) | First run, quiet and busy days, loading, four kinds of failure, every optional flag off, a team (Roster), greetings by hour, what a person can change |
| 03 | [Hero and Docky](03-hero-and-docky.png) | The hero's anatomy, the eight parts of Docky's line, his seven faces and when each shows, the actions and the phone hero |
| 04 | [Tonight](04-tonight.png) | Everything that can be in focus, the reply clock, Up next rows opened in place, deal to-dos, room left, after Approve & send |
| 05 | [The money card](05-money-card.png) | The chart without dashed lines, behind, passed, no goal, day 1, loading and failed, setting a goal, hover, after a find |
| 06 | [Docky's finds](06-dockys-finds.png) | The Deals Docky card on Today; the open find for each of eight kinds; See all; after an answer |
| 07 | [Where the money is, and Reply next](07-money-strip-and-reply-next.png) | Three strip cells in the Deals words; Reply next rows, next steps, marks, filters, empty filter, hover, loading |
| 08 | [This week, and Finish setting up](08-this-week-and-setup.png) | One row per piece with its cover; every kind of row; a day picked; nothing due; flag off; every setup state |
| 09 | [Flows and motion](09-flows-and-motion.png) | Approve & send, remind, record a find, Mark paid with TDS or a part payment, follow-ups, reconnect, live updates, the motion table |
| 10 | [Phone and tablet](10-phone-and-tablet.png) | 390 px top to bottom, a bottom sheet, a row opened, loading, the order; tablet at 820 × 1180 |
| 11 | [Foundations](11-foundations.png) | Colour meanings, type, icons, words to use and avoid, money formats, what each number means, breakpoints, access |

## Audit

What the built page (with every preview on, and with every flag off) does today, and what changes.

| Part | Found | Fix (sheet) |
|---|---|---|
| Money chart | The goal line is dashed, the pace line dotted and the found marker dashed, against the rule that data is never dashed | Solid lines: the goal in white at 42%, the pace in green, the found amount as an orange bar with a "+₹1.3L found" chip (05 · A1) |
| Where the money is | "Paid this month ₹3.3L" repeats "Earned in December ₹3,25,999" in the card above | Three cells; earned money lives only in the money card (07 · A1, A2) |
| Where the money is | "Possible in your creators' DMs" and "Waiting on payment" differ from the Deals words | "In talks" and "Owed to you", with In talks counted by the same function Deals uses (07 · A1; 11 · D, E) |
| This week | "2 reels go live" merges two pieces into one row | One row per piece, with its cover and the deal page's stage chip (08 · A1, A4) |
| Docky's finds, Pune Run Expo | The demo bank alert says INR 66,080, but a brand that keeps TDS pays ₹60,480 | "₹60,480 + 10% TDS (₹5,600) = invoice DM-2026-27-003"; the demo data changes with the Deals plan, Task 9 (06 · B2) |
| Docky's finds, posts | "Is this the 2 reels" with "2 of 2 delivered" asks about a whole deal | One question per piece: "Is this Reel 2 for Pune Run Expo?" (06 · B3) |
| Docky's finds, the card | Several filled emerald buttons in one card, one per find | The Deals Docky card: one find open with its source, quote, why and "what changes", one filled button; the rest one line each (06 · A) |
| Tonight, Up next | Rows use their own layout; late money isn't amber | The Deals Next up row: words, a date chip (amber when late), one outlined button (04 · A) |
| First run | A disabled Record a deal in the hero | The hero offers Connect Instagram; Tonight's empty state has no second Connect button (02 · A1) |

## Rules to build from

1. **Page order, every width:** hero, Tonight, the money card, Docky's finds, Where the money is, Reply next, This week, Finish setting up. On desks (1024 px and up) Tonight sits beside the money card and Reply next beside the side column. Nothing is hidden on phones.
2. **Tonight's order** (first match first): the reply to send; the most overdue payment; a deal to-do that can't wait (new); a broken connection; follow-ups due; the next overdue payments. Messages to check wait in the finds unless that's all there is. Three items when a reply with a draft leads, five otherwise.
3. **Deal to-dos in Tonight (new):** across every open deal, take the `nextUp` items of rank 2 to 4 (a piece due today, changes the brand asked for, an approval that blocks a post within 3 days). Tonight shows the earliest one; the rest stay on Deals. Its button is the deal page's step, such as "Copy review link".
4. **Reminders:** a payment reminded in the last 3 days stays off Tonight. The date comes from the invoice's `lastRemindedAt`, set by Send reminder and by Mark reminded.
5. **The reply clock** shows only when Instagram's window closes within 6 hours. It is warm, not red; red only in the last 10 minutes; hours and minutes above an hour; grey once closed, with the closed-window block (04 · B4, C).
6. **Docky's line** is built from the parts in 03 · B, in that order; **his face** is `todayMood()`, first match wins (03 · C).
7. **One filled button per card.** Ink for work; emerald only when the button records money (Record the deal when it's money, Mark paid). Everything else is outlined or a ghost button.
8. **Docky's finds:** money first, biggest first; one open at a time; guesses show Sure (3 bars) or Likely (2), facts (an answer, a date, the terms) show none; every apply opens the same sheet or dialog as on Deals; Not this asks why, has Undo and teaches Docky; when nothing is left the card leaves the page.
9. **Mark paid** is the Deals dialog: the bank amount and TDS, the sum against the invoice, and "Only part arrived?" for a short amount. A part payment leaves the invoice open; revenue counts the fee's share of what arrived.
10. **Where the money is:** In talks (opens the Inbox), Agreed, in progress (opens Deals), Owed to you (opens Deals sorted by money owed), with what's late in amber.
11. **Reply next:** biggest first, follow-ups due after them, at most 7 rows, then "N more in your inbox". A mark that would repeat the next step beside it is left out. An empty filter says why and offers Biggest first.
12. **This week:** seven days from today, rows from `comingUp`, one per piece. Tapping a day shows only that day.
13. **Nothing sends without a person.** Approve & send and Send reminder wait out the undo window (5 s by default, 10 or 20 s in Settings) before anything leaves; offline, nothing queues.
14. **When something fails,** keep the last data on screen and say what didn't happen, in the part that failed (02 · C).
15. **Live updates never move what's under the pointer or the caret.** New items join Up next in their place; while the person types, a "1 new for tonight" pill waits (09 · G).

## Motion

The tokens already in `globals.css`. One Docky moment at a time.

| What | Duration | Ease | Reduced motion |
|---|---|---|---|
| Press | 140 ms | `--ease-dd-out` | No scale |
| Hover, cross-fade, the open find changing | 140 ms | `--ease-dd-standard` | Kept |
| A row opening in place, an item leaving | 340 ms | `--ease-dd-standard` | Fade only |
| Sheet, dialog, toast | 340 ms | `--ease-dd-sheet` | Fade only |
| Undo window | 5 s (10 or 20 s in Settings) | linear | Kept |
| Ring, chart, the found bar joining the line | 520 ms | `--ease-dd-out` | Final state |
| Money count-up | 800 ms | `--ease-dd-out` | Final value |
| Docky: wave on the day's first visit, hop when a Tonight item is done | once | spring | Still |

## Data and functions shared with the Deals plan

Today needs no new tables of its own. It reuses what the [Deals plan](../../superpowers/plans/2026-12-17-deals-redesign.md) adds, so it should be built after that plan's tasks 1 to 9 and 15.

| Need | Exists today? | Proposal |
|---|---|---|
| Deal to-dos for Tonight | `nextUp` (Deals plan, Task 1) | Tonight takes ranks 2 to 4 across deals (rule 3) |
| When a payment was last reminded | `lastRemindedAt` (Task 7) | `remindedRecently` reads it instead of the activity log |
| Part payments | `InvoicePayment`, `partRevenueMinor` (Task 3) | Mark paid with "Only part arrived" (09 · D) |
| A bank amount after TDS | `matchPayment` with `tdsMinor` (Task 9) | The Pune find reads ₹60,480 + ₹5,600 |
| The strip and This week | `homeFigures`, `comingUp` (Task 15) | Today calls the same functions as the Deals home |
| In talks | `talkingThreads` in `apps/web/src/lib/deals-list.ts` | Move it to a shared web lib so Today and Deals count the same threads |
| Results due | `resultsDueDays` (Task 8) | The results-due find and the This week row |
| An advance invoice to create | `advancePercent` exists; the `invoice` find covers only the balance | Extend the find to `nextUp`'s `invoice_to_create` advance case (06 · B6) |
| Monthly goal | `monthlyGoalMinor` exists | None |
| Sure or Likely | `confidence()` in `today-finds.ts` exists | None; facts keep no bars |
| Live updates | Today refreshes only with the snapshot | Refresh on window focus and every 60 s while visible; add new items to Up next without moving the focus |

## Flags

| Part | Flag | When it's off |
|---|---|---|
| This week | `dealsWorkspace` | Deals in progress (money only) takes its place; finds about pieces, results and invoices go |
| Invoice finds, Mark paid on an invoice | `invoices` | No invoice finds; Mark paid works on the deal |
| Payment finds and the found bar for them | `paymentDetection` | Gone |
| "Is this Reel 2?" finds | `postDetection` | Gone |
| Brand answers in finds, "approved by brands" in the line | `brandReview` | Gone |
| "Review 5 drafts" | `draftQueue` | "Open inbox" |
| Comment replies in Drafted for you | `commentLeads` | Gone |
| About you as a setup step | `creatorKnowledge` | No step |

With every optional flag off the page is still whole (02 · D1): hero, Tonight, the money card, the strip, Reply next, Deals in progress and setup.

## Suggested build order

The build plan is [`docs/superpowers/plans/2026-12-17-today-redesign.md`](../../superpowers/plans/2026-12-17-today-redesign.md). It turns these steps into four phases.

1. After the Deals plan's tasks 1 to 9 and 15: move `talkingThreads` to a shared lib, and have Today call `homeFigures` and `comingUp`.
2. The money chart without dashed lines, and its labels from data (05).
3. Where the money is: three cells in the Deals words (07 · A).
4. Docky's finds in the Deals card, reusing the Deals Docky card component; Mark paid through the Deals dialog (06, 09 · C and D).
5. Tonight: the Deals Next up row, deal to-dos, `lastRemindedAt` (04).
6. This week from `comingUp`, with covers (08).
7. First run, errors and offline (02 · A and C).
8. Phone and tablet (10), then motion and live updates (09).
9. Tests for both states of every flag in the table above.

## Decisions (settled 17 December)

All five were settled as recommended. Build them as drawn on the sheets.

1. **Three strip cells instead of four.** "Paid this month" goes because the money card above already says it.
2. **Docky's finds use the Deals card pattern:** one find open, the rest one line each, so a find reads the same on Today and on a deal.
3. **Deal to-dos go in Tonight,** one at a time, between the most overdue payment and a broken connection. It's the one Deals job that can't wait for the Deals tab.
4. **First run offers Connect Instagram in the hero,** instead of a disabled Record a deal.
5. **Today refreshes lightly while it's open:** on window focus and every 60 s while visible. Without it, sheet 09 · G (a new message arrives) would only happen after an action or a reload.
