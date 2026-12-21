# Revenue: audit and three directions (18 December 2026)

**Status:** three directions drawn for review. Nothing is built, and no design guide exists yet: once a direction is chosen, the full guide follows (the `screen-design-guide` process, as for Deals, Today and Inbox). All three directions sit inside the app frame (dark labelled rail, slim top bar).

**Files:** the images are in [`2026-12-18-revenue/`](2026-12-18-revenue/).
- Today's page is in the `00-current-*.png` files: desk, desk with every preview on, Year and tax, and phone.
- Each direction has a main sheet and an opened sheet:
  - A: [`a-statement.png`](2026-12-18-revenue/a-statement.png) and [`a-statement-opened.png`](2026-12-18-revenue/a-statement-opened.png)
  - B: [`b-month-story.png`](2026-12-18-revenue/b-month-story.png) and [`b-month-story-opened.png`](2026-12-18-revenue/b-month-story-opened.png)
  - C: [`c-buckets.png`](2026-12-18-revenue/c-buckets.png) and [`c-buckets-opened.png`](2026-12-18-revenue/c-buckets-opened.png)

## 1. What Revenue is for

Revenue answers three questions, in this order:
1. **How did this month go?** What came in against the goal and against last month.
2. **What is still owed, and what do I do about it?** Late, due and agreed money, each with its one next step.
3. **What do I hand my accountant?** The year's earned fees, kept apart from GST, TDS and invoice totals.

Nothing else belongs here. Reply speed and lead stages belong to Inbox and Deals.

## 2. What's wrong with it now

| Part | Found | Fix |
|---|---|---|
| Owed and Sales | The same brand has two names on one screen. Owed says "Pune Run Expo" (fixed on 18 Dec), but Sales still says "@punerunexpo". `DemoLedgerEntry` has no `counterpartyName`, and neither does the year report's `byBrand`. | Show the name everywhere, with the handle second. Add `counterpartyName` to ledger entries and to `byBrand` (§5). |
| Owed rows | Two filled emerald "Mark invoice paid" buttons on one page. | Allow one filled Mark paid per page, on the row Docky thinks is paid. The others become plain Mark paid. |
| Owed rows | Nomad Loop is a gifted deal, yet it sits under Owed at ₹0 and offers Create invoice. | Gifted deals never show as owed. They appear on Year and tax as "Gifted products, not counted". |
| Owed total | One "Owed" number mixes invoice totals with GST (TeaLeaf, Pune Run Expo) and an agreed fee without tax (The Founders Circle). | Every amount says "with GST" or "fee". The total splits invoiced from agreed: ₹1,36,880 invoiced + ₹50,000 agreed. |
| Owed name link | The brand name opens the conversation, not the deal. | The name opens `/deals/[id]`. The conversation moves to its own action. |
| This week, Coaching and courses | Reply speed and lead stages sit on a money page. | Move them off Revenue (decision 1). |
| Month pills and 6-month chart | Both choose a month and show its total. | Keep one month picker. Each direction draws it differently (stepper, ribbon or stepper with tiles). |
| Goal ring | It shows 81% with no label. | Label it "81% of ₹4,00,000", with the pace. |
| Exports | Two buttons: "Export CSV" and "Export for your accountant". Neither says what you get. | "Export December CSV" on By month, and "Export FY 2026–27 CSV" on Year and tax, where the statement says what it holds. |
| Sale rows | Edit and delete icons show on every row. | Move them into a row menu or the opened row. Delete is red text, with a 5 s Undo. |
| Year: By brand | The list includes coaching clients, yet is titled "By brand". Its "Pays in" column is mostly dashes. | Retitle it "Brands and clients". Show how fast they paid only where it is known. Otherwise say "Not tracked". No dash columns. |
| H1 | On desks, "Revenue" repeats the top bar. | Drop the H1 on desks and keep it on phones. |
| Record a deal | An emerald header button competes with Mark paid. | Make it an outline button. Emerald stays only for recording money received. |
| Demo data | Sale dates after today are pulled back to today, so three December sales show 18 Dec. | Fix the demo world so every sale has its own correct weekday (§5). |

## 3. What research says

- **Owed is split by urgency, and each part opens its own list.** FreshBooks' outstanding-invoices graph separates overdue from outstanding and clicks through to the invoices (support.freshbooks.com/hc/en-us/articles/115015407988). Xero's "Invoices owed to you" splits awaiting payment from overdue (productideas.xero.com).
- **A period is compared with the one before it.** Stripe's home charts show this period against the last (support.stripe.com/questions/dashboard-home-page-charts-for-business-insights).
- **From our own research** (`docs/research/01-premium-ux.md`):
  - "charts are the interface" (Copilot);
  - money comes first on the phone (Stan);
  - estimated money is kept visibly apart from confirmed money.

## 4. Three directions

All three use the same December world:
- **Earned:** ₹3,25,999 from 7 sales, 81% of a ₹4,00,000 goal, on pace for ₹5.6L, up 38% on November's ₹2,36,999.
- **Owed:** ₹1,86,880 in all:
  - TeaLeaf, ₹70,800 with GST, 6 days late;
  - Pune Run Expo, ₹66,080 with GST, due Thu 31 Dec, which Docky thinks is paid;
  - The Founders Circle, ₹50,000 agreed fee.
- **FY 2026–27 so far:** ₹10,39,996 earned, ₹1,40,000 invoiced, ₹25,200 GST, ₹9,900 TDS.

Each direction uses different components and a different way to open a row.

| | A · Statement (Docky's pick) | B · Month story | C · Buckets |
|---|---|---|---|
| Idea | A bank statement. A dark band of four figures, two charts, then one tabbed table. | The month as it happened: a months ribbon, a dark step-line hero, a day-by-day feed and a four-stage track per owed deal. | All light tiles. Four bucket tiles, each with a ring or donut, then chips filtering a grid of brand and client cards. |
| Earned | The first figure in the band, with the goal bar beside it. | The hero: Today's money card made bigger, with the same step line, November behind it and the goal line. | A goal ring tile. |
| Owed | A tab of rows: status, invoice, due date, one action each. | "On its way" tracks: Agreed → Invoiced → Due → Paid. | An Owed donut tile, plus cards filtered by the Owed chip. |
| Opening a row | A side sheet: what Docky read, the invoice's fee, GST and total, and the whole deal. | Opens in place, under the row. | A centred dialog for the brand: everything with them this year. |
| Year and tax | The same page with the financial year swapped in: band, Apr–Mar bars, a brands and clients table. | A year step line, a statement card for the accountant, and a ranked list of who paid. | Quarter tiles, tax tiles, a grid of who paid, and an export tile. |
| Best at | Scanning and sorting many sales. Familiar to anyone who reads a statement. | Telling the month's story. Agrees with Today. | Reading the four answers at a glance. |
| Weak at | Looks plainest. | Many sales are hard to scan or sort. | Shares, not time; cards take room. |

**Recommendation: A, Statement.** It is the most familiar pattern, the one used by FreshBooks, Xero and bank statements. It holds 100 sales as well as 7. It keeps owed, sales and brands in one table with tabs, and puts the evidence for Mark paid next to the button. B's step line already lives on Today, so Revenue doesn't need to repeat it. C reads fastest but hides time and takes the most room.

## 5. Data the design needs

- **`counterpartyName`** on ledger entries (`DemoLedgerEntry` and the API's ledger rows) and on the year report's `byBrand`. All three directions show names, not handles.
- **Owed rows** need to say whether the amount includes GST, the invoice number, the due date, and whether a reminder was sent and when.
- **The demo world:** sales on their own December dates (Fri 18, Thu 17, Wed 16, Sat 12, Tue 8, Thu 3 and Thu 3), with no clamping to today.
- **For B only:** invoice events (sent, fell due) in the month feed.
- **For "paid within" in Year and tax:** the date a deal was agreed and the date it was paid. Until both exist, show "Not tracked", never a dash.

## 6. Flags

- **Year and tax** stays behind `revenueReports` (`FEATURE_REVENUE_REPORTS_ENABLED`, default off until a chartered accountant reviews it).
- **Owed invoice rows** follow `invoices`.
- **Looks paid** follows `paymentDetection`.
- **Deal links** follow `dealsWorkspace`.

No new flag is needed for the redesign itself.

## 7. Decisions for you

1. **This week and Coaching and courses.** Move reply speed to Inbox (or Studio) and lead stages to Deals? Recommended: yes, both off Revenue.
2. **Which direction?** A (recommended), B or C.
3. **The figures band in A:** dark, like the drawing and Today's money card, or light?
4. **Record a deal in the header:** an outline button (recommended), or only in the palette and on Deals?
5. **Names:** add `counterpartyName` to ledger entries and the year report (recommended: yes, as part of the build).

## 8. The design guide (18 December)

Direction A, Statement, was chosen, with the four recommendations above taken: This week and Coaching and courses move off Revenue, the band is dark, Record a deal is outline, and `counterpartyName` joins ledger rows and the year report.

The full guide is in [2026-12-18-revenue-design-guide](2026-12-18-revenue-design-guide/README.md): twelve sheets, from the annotated desk to the phone and foundations, with the rules, motion, data gaps, flags, build order and the decisions still open. What it adds beyond the mockup:

- **One filled button per page:** the emerald Mark paid on the row Docky thinks is paid. Every other Mark paid is outline; Save goal is ink.
- **The whole row opens a side sheet** with the deal's money, its next step and its history. Open deal and Open conversation move into the sheet and the row's ⋯.
- **Every owed amount says "with GST" or "fee",** and the Owed order is fixed: looks paid, late, sent, drafts, agreed.
- **Remind never sends:** it drafts in the conversation or copies, with the tone set by days late, and Remind again after 3 days.
- **Delete sale has no dialog,** only 5 s Undo. Deleting an invoice's sale reopens the invoice.
- **Year and tax** gets presets and a Months… range, By month, Invoices, and Brands and clients tables, a gifts list, a note for the accountant and a named CSV. It stays behind `revenueReports`.
- **Data the model lacks:** `counterpartyName` on ledger rows and `byBrand`; invoiced, GST and TDS per month; invoice drafts and `sentAt`; a reminder count; the brand's deal type in the year table.

On 19 December the guide's five open decisions were taken as recommended: a short payment keeps the rest owed; TDS counts in Earned; gifts get no value field until the chartered accountant's review; invoices gain a draft status and a sent date; past goals aren't kept. The guide's README records them as decisions 5 to 9.
