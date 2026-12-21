# Revenue redesign Implementation Plan

> **For agentic workers:** Work through this plan phase by phase, in order. Steps use checkbox (`- [ ]`) syntax: tick each one in this file as you finish it, so a later session can resume. **Do not commit.** The main session commits after it reviews the work.

**Goal:** Build Revenue (`/ledger`, By month and Year and tax) as the Revenue design guide draws it. That covers:
- a slim header with a month stepper;
- a dark band of four figures;
- the month chart and the deal-type card;
- one table with three tabs: Owed to you, Sales, Brands and clients;
- a side sheet for every row;
- the money actions;
- Year and tax;
- the phone layout.

**Architecture:** `app/ledger/page.tsx` (322 lines today) becomes a thin page that reads the URL and the data hooks. The parts live in a new folder, `apps/web/src/components/revenue/`.
- The rules are pure functions in one new core file, `packages/core/src/revenue-rules.ts`, with one test file.
- The API gains names, invoice numbers and TDS on ledger rows; per-month tax figures, invoices and gifts in the year report; invoice drafts, a sent date and a reminder count. That takes one migration.
- Wherever Revenue does something the deal page already does, it reuses the deal page's component: `MarkPaidDialog`, `ReminderSheet`, `DealSheet`, `InvoiceSheet`, `GoalSheet` and `Bars`.

**Tech Stack:** Next.js 16 App Router (client components), React, Tailwind 4 with the tokens in `apps/web/src/app/globals.css`, lucide-react, Fastify, Prisma with Postgres, Vitest, Playwright.

**Spec:** the Revenue design guide, `docs/redesign/2026-12-18-revenue-design-guide/README.md`, and its 12 sheets. All nine of its decisions are taken; build them as drawn, except where this plan says otherwise under "Pinned".
- Readable slices of every sheet, 1100 px tall, are in `D:\code\.tools\tmp\mockups\revenue-guide\slice-gNN-i.png`. Open them with the Read tool: the full sheets are too tall to read.
- The exact words of every specimen are in the source scripts beside them, `gNN.cjs`, with shared parts in `rg.cjs` and the mockup kit in `..\revenue\rkit.cjs`. Grep the scripts for words instead of reading them off a picture. A specimen's note (the last argument of `spec(...)`) states its rule.
- In this plan, "08 · A2" means sheet 08, specimen A2.

## How to work quickly

The user asked for speed and as little testing as is safe. So:

- **Four phases, no micro-tasks.** Each phase ends with one run of `npm run typecheck`, `npm run lint` and `npm test`, plus one set of screenshots compared with the slices it names.
- **Tests:** add tests only for:
  - the money rules in `revenue-rules.ts`;
  - the API changes listed in Phase 1;
  - the existing tests your changes break (update them).

  Check components on screenshots, not with component tests.
- **While you work,** run only the file you're changing, for example `npx vitest run test/revenue-rules.test.ts` from `/D/code/dealdock-app/packages/core`.
- **Reuse before writing.** The table under "What Revenue reuses" lists what already exists. Extend it; don't write a second copy.
- **End to end:** run the e2e specs that open `/ledger` once, in Phase 4. Update their selectors; don't add new specs.

## Global Constraints

- **Nothing sends from Revenue.**
  - Remind drafts a reminder in the conversation, or copies it.
  - A message goes out only through the existing send route, after a person approves a specific draft with its idempotency key.
  - The send route may *record* that an invoice link or a reminder went out (Phase 1). It never sends anything new.
- **Imports.** The web never imports `@dealdock/ai` or `@dealdock/messaging`. `npm run lint` checks this.
- **Money is integer minor units (paise),** never floats. CSV amounts are rupees with 2 decimals, made from paise with integer maths (`Math.trunc(m / 100)` and `m % 100` padded to two digits), never by dividing by 100.
- **Flags:**
  - The web reads them with `useFeature` / `useFeatures`. A part whose flag is off disappears completely: no dead buttons, and no empty states that point at it.
  - The API answers `404 { error: "feature_disabled" }` for a disabled feature's routes.
  - What each flag removes is the README's Flags table. Test both states of each flag you touch: an API test for the refusal, a screenshot for the hiding.
  - No new flag.
- **Colour means one thing** (12 · A):
  - Emerald: money that arrived, and buttons that record money.
  - Amber: late. Never red.
  - Docky orange: Docky's guesses only.
  - Red: destructive or broken only (Delete sale, Remove goal, a failed save).
  - Ink: buttons that do work.
- **Buttons.**
  - One filled button per page: the emerald Mark paid on the first looks-paid row, or none.
  - One filled button per sheet or dialog.
  - Record a deal is outline in the header.
  - Every label says what it does.
  - No "+" in the top bar.
- **No dashed or dotted lines for data.** Docky's art comes only from `/public/docky/*`. Instagram shows its glyph and email a mail icon, never the Gmail logo.
- **Words** follow 12 · D (say / don't say). Names lead, the handle comes second. Use "Brand or client", never "counterparty".
- **Motion** uses the tokens in `globals.css` and the README's motion table, and respects `prefers-reduced-motion`.
- **Machine and environment:**
  - Node 22 is at `/d/code/.tools/node_modules/node/bin/node.exe`.
  - Prefix test and tsc runs with `TMP=/d/code/.tools/tmp TEMP=/d/code/.tools/tmp`.
  - Run vitest from `/D/code/dealdock-app/...` with a capital D.
  - Code files use CRLF line endings. C: is nearly full: keep scratch files and screenshots on D:.
  - The main session's demo server is at http://127.0.0.1:3100. Use it for screenshots and e2e. Never start, restart or stop a server. If it stops answering, say so and carry on with the work that doesn't need it.
  - For e2e, set `E2E_BASE_URL=http://127.0.0.1:3100 E2E_START_WEB=false E2E_DEMO_PRODUCT=true E2E_REAL_PRODUCT=false`.
  - Before loading a page, set the localStorage key `dealdock-demo-previews` to turn every preview on.
  - Write screenshots under `D:\code\.tools\tmp\revenue-build-shots\<phase>\`.
  - Don't edit `apps/web/AGENTS.md`. Don't touch `.claude/` or `.env`.
- **Checks:** report exactly which checks ran and their results. `npm run test:integration` and `npm run test:browser` need Postgres, Redis and a browser: never claim them unless they ran.

## Pinned (decided here; build as written)

1. **Invoice drafts get no number.** A draft's `number` is null until it's issued, so an abandoned draft never leaves a gap in the GST series. The Invoice column shows "Draft" in place of a number. This is the one deviation from 04 · B ("DM-2026-27-001 · draft").
2. **Issued but not sent.**
   - The migration backfills `sentAt = issuedAt` for every invoice that exists.
   - A newly issued invoice with no `sentAt` shows the grey pill "Not sent yet". Its sub line reads "Send the link from the conversation, or Mark as sent in ⋯".
   - It orders with Sent. Late still counts from `dueAt`.
3. **This week and Coaching and courses** come off Revenue (`<WeekStats />` and `<PipelineSummary />` leave `page.tsx`). Their new homes in Inbox and Deals are a follow-up with its own small design. Don't place them anywhere in this build; leave the components in place.
4. **The brand sheet's yearly figure** (06 · C, "Earned this financial year") needs the year report, so it shows only while `revenueReports` is on. With the flag off the first line reads "Earned in December".
5. **CSV files:**
   - The month CSV is `dealdock-revenue-2026-12.csv`, with columns `date,brand_or_client,creator,type,for,invoice,fee_inr,tds_inr` (08 · G2).
   - The range CSV is `dealdock-revenue-fy-2026-27.csv` for a financial year, `dealdock-revenue-q3-2026-27.csv` for a quarter, and `dealdock-revenue-2026-07-to-2026-12.csv` otherwise. Its columns are `date,brand_or_client,creator,type,for,invoice,fee_inr,gst_inr,invoice_total_inr,tds_inr` (09 · D).
   - `brand_or_client` is the name, falling back to the handle. `creator` is the creator's handle.
6. **Edit sale** changes the amount, the day it arrived, the type and the note (05 · D). The day is sent as `closedOn: "YYYY-MM-DD"` and stored at 12:00 org time. A future day answers 400 `future_date`.
7. **URL state:** `?month=YYYY-MM`, `&account=<igAccountId>`, `&tab=owed|sales|brands`, `&open=deal:<id>|sale:<id>|brand:<handle>`, and for Year and tax `&view=year&from=YYYY-MM&to=YYYY-MM`. Back and forward work. A link with `open=` opens its sheet (07 · D).

## Review Focus

Each line is pinned by a test in the phase named.

1. **A payment in two parts.** ₹35,400 of TeaLeaf's ₹70,800 leaves ₹35,400 owed: the row reads Part paid, "left, with GST", and stays late. A second payment of the rest closes it. (Phase 1, `owedStatus` and `owedDeals`)
2. **Owed order at the edges.**
   - Two looks-paid rows: the bigger one comes first and alone gets the filled button.
   - A sent invoice due today comes before one due tomorrow.
   - A gifted deal (fee 0) never appears.
   - (Phase 1, `compareOwed`, `filledOwedId`, `owedDeals`)
3. **The Remind again clock.**
   - Reminded Fri 18 Dec: no on Sun 20, yes on Mon 21, both counted in org-local days.
   - A payment after the reminder makes it yes at once.
   - (Phase 1, `canRemindAgain`)
4. **Rounding.**
   - ₹3,99,999 of a ₹4,00,000 goal reads 99%, never 100%.
   - December's types (₹2,19,000, ₹54,000, ₹45,000, ₹7,999) read 67, 17, 14 and 2, which add up to 100.
   - Change vs a ₹0 month is null, so it's hidden.
   - (Phase 1, `goalPct`, `sharePcts`, `changePct`)
5. **Invoice numbers stay gapless.**
   - Two drafts issued in the opposite order to how they were saved get consecutive numbers in the order they were issued.
   - A draft that's deleted consumed no number.
   - (Phase 1, API invoices test)

## What Revenue reuses

| Revenue needs | Use | From |
|---|---|---|
| What's owed, and its totals | `dealOwedMinor`, `owedTotals`, `isDealOpen` | `packages/core/src/deals.ts` |
| Reminder tone by days late | `reminderTone(daysLate)` | `packages/core/src/deals.ts:286` |
| A deal's money words and facts | `dealMoneyFact`, `moneyLineWords`, `moneyFactOf` | `packages/core/src/deal-money.ts`, `apps/web/src/lib/deal-words.ts` |
| Year, quarter and range rules | `presetRange`, `isValidRange`, `rangeLabel`, `fiscalYearStartMonth` | `packages/core/src/revenue-report.ts` |
| The fee part of a payment | the server's `revenueMinor` (deals repo, line ~208), shown by `MarkPaidDialog`'s preview | `packages/db/src/repos/deals.ts`. Don't write a second calculation. |
| Mark paid with TDS and part payments | `MarkPaidDialog({ paying, ctx, onClose })` | `components/deal/mark-paid-dialog.tsx` |
| Remind | `ReminderSheet({ deal, invoice, ctx, onClose })`, `appStore.markInvoiceReminded` | `components/deal/reminder-sheet.tsx`, `lib/api-store.ts` |
| A reminder drafted in the conversation | `appStore.generateDraft(threadId, { purpose: "payment_reminder", dealId, instruction })`: the thread draft route already takes that purpose (`DraftRequest` in `api-types.ts`) | `lib/api-store.ts:689`, `apps/api/src/routes/drafting.ts` |
| Not this payment, with Undo | `appStore.dismissPaymentHint`, `restorePaymentHint` | `lib/api-store.ts` |
| Docky's payment find | `PaymentHintDto` | `packages/core/src/payment-signal.ts` |
| Record a deal | `DealSheet` | `components/deals.tsx` (or `components/deals-home/record-deal-sheet.tsx`; use whichever the Deals build left in use) |
| Create invoice | `InvoiceSheet` | `components/invoices.tsx` |
| Monthly goal | `GoalSheet`, `appStore.setGoal` | `components/goal-editor.tsx` |
| A deal's history in the side sheet | `deal-history.ts` | `apps/web/src/lib/` |
| Bars | `Bars` (add a `goal?: { value: number; label: string }` prop for the solid goal line) | `components/ui/charts.tsx` |
| Counting money | `MoneyCounter` with a `countId` | `components/ui/money-value.tsx` |
| Delete with Undo | `runUndoable` | `lib/undo.ts` |

If one of these is named differently by now, use what exists and note the change in your report.

---

## Phase 1: Rules, data and the migration

**Files:**
- Create:
  - `packages/core/src/revenue-rules.ts`, exported from `@dealdock/core`, with `packages/core/test/revenue-rules.test.ts`;
  - `packages/db/prisma/migrations/202612190001_revenue_redesign/migration.sql`.
- Modify:
  - `packages/db/prisma/schema.prisma`;
  - `packages/db/src/repos/ledger.ts`, `packages/db/src/invoice-rows.ts` and the invoices and deals repos;
  - `packages/core/src/api-types.ts` and `packages/core/src/revenue-report.ts`;
  - `apps/api/src/routes/ledger.ts`, `invoices.ts` and `threads.ts` (send);
  - `apps/api/test/ledger-route.test.ts`, `revenue-report-routes.test.ts` and `invoices.test.ts`;
  - `apps/web/src/lib/types.ts`, `api-store.ts`, `demo-store.ts`, `demo-data.ts`;
  - `apps/web/src/app/globals.css`.

**Interfaces:**

```ts
// packages/core/src/revenue-rules.ts
export type OwedKind = "looks_paid" | "late" | "due_today" | "sent" | "not_sent" | "draft" | "agreed";
export interface OwedStatus { kind: OwedKind; /** late: days late; sent: days until due. */ days: number | null; partPaid: boolean }
/** Open deals with money still owed and a fee above 0 (gifted deals never). One per deal. */
export function owedDeals(deals: readonly DealDto[]): DealDto[];
/** Org-local calendar days. looksPaid: a payment hint for this deal and paymentDetection on. */
export function owedStatus(deal: DealDto, now: number, timezone: string, looksPaid: boolean): OwedStatus;
/** "Looks paid" · "6 days late" · "Due today" · "Sent · due in 13 days" · "Not sent yet" · "Invoice draft" · "Agreed". */
export function owedStatusWords(status: OwedStatus): string;
export interface OwedFacts { id: string; status: OwedStatus; owedMinor: number; dueAt: string | null; agreedAt: string }
/** First match wins: looks_paid (biggest first) → late (most days) → due_today → sent and not_sent (soonest due) → draft → agreed. */
export function compareOwed(a: OwedFacts, b: OwedFacts): number;
/** The id of the first looks-paid row in an ordered list, or null. Only that row's Mark paid is filled. */
export function filledOwedId(ordered: readonly OwedFacts[]): string | null;
/** Remind again 3 org-local days after the last reminder; at once after a payment that came later. */
export function canRemindAgain(lastRemindedAt: string | null, lastPaymentAt: string | null, now: number, timezone: string): boolean;
export function defaultTab(input: { isCurrentMonth: boolean; owedCount: number }): "owed" | "sales";
export function secondTile(input: { isCurrentMonth: boolean; accountPicked: boolean }): "goal" | "share" | "biggest";
/** Rounded down: 100 only once reached. Null without a goal. */
export function goalPct(earnedMinor: number, goalMinor: number | null): number | null;
/** Rounded to the nearest whole %. Null when last month is 0. */
export function changePct(thisMinor: number, lastMinor: number): number | null;
/** Largest remainder: whole percents that add up to 100 (empty or all-zero gives zeros). */
export function sharePcts(values: readonly number[]): number[];
```

```ts
// packages/core/src/api-types.ts (changed)
export type InvoiceStatus = "draft" | "issued" | "paid" | "void";
// InvoiceDto gains:
number: string | null;              // null while draft
sentAt: string | null;
remindCount: number;
lastRemindedVia: "sent" | "copied" | null;

// The ledger entry (web DemoLedgerEntry and the API's ledger rows) gains:
counterpartyName: string | null;    // the deal's counterpartyName; null without a deal
dealTitle: string | null;
invoiceNumber: string | null;
tdsMinor: number | null;
daysToPay: number | null;           // same rule as revenueReportLines' daysToPay
igAccountId: string;

// packages/core/src/revenue-report.ts (changed)
RevenueBrandRow: + name: string | null; + dealType: DealType  // the type with the most earned
byMonth rows:    + invoicedMinor: number; + taxChargedMinor: number; + tdsMinor: number
RevenueReportDto: + invoices: RevenueInvoiceRow[]; + gifts: RevenueGiftRow[]
export interface RevenueInvoiceRow { id: string; number: string; dealId: string; name: string | null; handle: string; sentAt: string | null; issuedAt: string; dueAt: string; subtotalMinor: number; taxMinor: number; totalMinor: number; status: InvoiceStatus; paidAt: string | null }
export interface RevenueGiftRow { dealId: string; name: string | null; handle: string; title: string; agreedAt: string }
```

New or changed routes. The invoice routes return 404 `feature_disabled` while `invoices` is off; the report while `revenueReports` is off.
- `POST /deals/:id/invoices` accepts `draft?: boolean`. A draft is saved with `number: null` and status `draft`.
- `POST /invoices/:id/issue` turns a draft into an issued invoice and assigns the next number at that moment. 409 `not_draft` otherwise.
- `DELETE /invoices/:id` deletes a draft only. 409 `not_draft` otherwise.
- `POST /invoices/:id/sent` (Mark as sent) sets `sentAt` once. 409 `not_issued` unless issued.
- `POST /invoices/:id/reminded` takes the body `{ via?: "sent" | "copied" }` (default `"sent"`), adds 1 to `remindCount`, and sets `lastRemindedAt` and `lastRemindedVia`.
- The send route, after a successful send only:
  - a draft with `invoiceId` sets that invoice's `sentAt` if it's null;
  - a `payment_reminder` draft with a `dealId` marks the deal's oldest open issued invoice as reminded via `"sent"`.
- `PATCH /ledger/:id` accepts `closedOn` (Pinned 6).
- `GET /ledger` and `GET /ledger/report` return the new fields. Both CSV routes use the Pinned 5 names and columns.

- [x] **Step 1: Write `revenue-rules.test.ts`** with the demo world (today Fri 18 Dec 2026, `Asia/Kolkata`), one `it` per function plus the five Review Focus cases:
  - **Ordering:** Pune Run Expo (looks paid, ₹66,080) → TeaLeaf (6 days late, ₹70,800) → Founders (agreed, ₹50,000). `filledOwedId` is Pune Run Expo's id.
  - **Status words:** TeaLeaf reads "6 days late". Pune Run Expo with `looksPaid` false reads "Sent · due in 13 days".
  - **Goal:** `goalPct(325999_00, 400000_00)` is 81 and `goalPct(381999_00, 400000_00)` is 95.
  - **Change:** `changePct(325999_00, 236999_00)` is 38.
  - **Tiles and tabs:** `secondTile` past month → `"biggest"`; `defaultTab({ isCurrentMonth: false, owedCount: 3 })` → `"sales"`.
- [x] **Step 2: Run it** (`npx vitest run test/revenue-rules.test.ts` in `packages/core`). Expected: FAIL, functions missing.
- [x] **Step 3: Implement `revenue-rules.ts`** with the signatures above and export it from `packages/core/src/index.ts`. Use the existing days-late helper in `deals.ts` / `deal-money.ts` if there is one.
- [x] **Step 4: Run it again.** Expected: PASS.
- [x] **Step 5: Schema and migration.**
  - Add `draft` to `InvoiceStatus`. Make `Invoice.number` `String?`. Add `sentAt DateTime?`, `remindCount Int @default(0)` and `lastRemindedVia ReminderVia?`, with `enum ReminderVia { sent copied }`.
  - In the SQL: `UPDATE "Invoice" SET "sentAt" = "issuedAt" WHERE "status" <> 'draft'`. Keep `@@unique([orgId, number])`: Postgres allows many nulls.
  - Run `npx prisma generate`.
  - If the local Postgres is running (see `D:\code\.tools` notes), apply the migration with `npx prisma migrate dev`. Otherwise say it didn't run.
- [x] **Step 6: The API changes listed above.**
  - Number assignment moves from create to issue. Find `nextInvoiceNumber` in `packages/db/src/invoice-rows.ts`.
  - The PDF and `InvoiceSheet` treat a draft as not yet printable: the PDF route answers 409 `not_issued` for a draft.
  - Tax summaries and the year report leave drafts out, as they leave out void invoices.
- [x] **Step 7: API tests.**
  - Update the CSV and route tests your changes break.
  - Add one test for Review Focus 5 (drafts and numbers).
  - Add one for `/invoices/:id/reminded` with `via: "copied"`: `remindCount` becomes 1.
  - Add one for the 404 when `invoices` is off on `/invoices/:id/issue`.
- [x] **Step 8: The demo world** (`lib/demo-data.ts`, `lib/demo-store.ts`), mirroring every API change, including the new store methods:
  - `issueInvoice(id)`, `deleteDraftInvoice(id)`, `markInvoiceSent(id)`, `markInvoiceReminded(id, via)`;
  - `updateLedger` with `closedOn`.
  - Sales keep their own dates: find where demo sales are clamped to today (grep `closedAt` in `lib/demo-*.ts`) and remove the clamp.
  - December reads: Stride Collective ₹45,000 Fri 18; Ananya K ₹30,000 Thu 17; FreshBowl ₹1,20,000 Wed 16 (Rohan); Tara Bose ₹7,999 Sat 12; Vikram Rao ₹24,000 Tue 8; GlowTonic ₹75,000 Thu 3 (TDS ₹7,500); Pune Run Expo advance ₹24,000 Thu 3 (DM-2026-27-002, TDS ₹2,400). That's ₹3,25,999 over 7 sales.
  - Owed: Pune Run Expo DM-2026-27-003 ₹66,080 (sent Wed 16 Dec, due Thu 31 Dec, looks paid: ₹60,480 + TDS ₹5,600); TeaLeaf DM-2026-27-001 ₹70,800 (sent Wed 2 Dec, due Sat 12 Dec); The Founders Circle ₹50,000 fee (agreed Tue 15 Dec, session Tue 22 Dec).
  - Months: Jul ₹79,000 (2 sales), Aug ₹91,999 (3), Sept ₹1,64,000 (3), Oct ₹1,41,999 (3), Nov ₹2,36,999 (6), Dec ₹3,25,999 (7).
  - The full list of the 21 brands and clients is `BRANDS_FY` in `..\revenue\rkit.cjs` and `BR` in `g09.cjs`.
  - TeaLeaf needs an Instagram conversation so Remind can draft in it. The Inbox build may have added one: grep `tealeaf` in `lib/demo-data.ts` first.
  - Bump the demo session version by one.
- [x] **Step 9: The token.** Add `--dd-hero-waiting: #F5B544` beside `--dd-hero-alert` (light and dark) and its Tailwind name `text-hero-waiting`.
- [x] **Step 10: Phase check.** Run `npm run typecheck`, `npm run lint` and `npm test` from the repo root. Expected: all pass. Fix the type errors from `number: string | null` where they appear (deal page, PDF, history).

## Phase 2: The page

**Files:**
- Rewrite: `apps/web/src/app/ledger/page.tsx` (URL state per Pinned 7; it composes the parts below).
- Create `apps/web/src/components/revenue/`:
  - `revenue-header.tsx`: view switch, `MonthStepper`, `CreatorPicker`, Record a deal (outline) and Export, from 02 · B.
  - `figures-band.tsx`: four tiles in every state, from 03 · A–D.
  - `month-chart.tsx` and `types-card.tsx`: 03 · E–F. Clicking a type opens Sales filtered to it (03 · F3).
  - `revenue-tabs.tsx`, `owed-table.tsx`, `sales-table.tsx`, `brands-table.tsx`: 04, 05, 06.
  - `revenue-states.tsx`: first run, empty tabs, loading, couldn't load, offline (02 · A).
- Modify: `components/ui/charts.tsx` (`Bars` gets `goal`); remove `PipelineSummary` and `WeekStats` from the page (Pinned 3).

- [x] **Step 1: Header and URL.**
  - › is off on the current month. ‹ is off before the first month with a sale (02 · B1–B3).
  - The picker shows each creator's earnings for the month and is hidden with one creator (B4–B5).
  - Export names the month: "Export December CSV".
  - The view switch shows only while `revenueReports` is on.
- [x] **Step 2: The band** (03), using `secondTile`, `goalPct`, `changePct` and `owedTotals`:
  - Earned is hero green; ₹0 and words stay white.
  - "₹70,800 late · TeaLeaf" uses `text-hero-waiting`.
  - Each tile is a button: Earned opens Sales, the goal opens `GoalSheet`, Owed opens Owed to you, Average opens Sales biggest first.
- [x] **Step 3: Charts.**
  - Six months ending on the month on screen; the selected bar is emerald; the goal line is solid and labelled, and only for the current month with all creators.
  - Hover shows "October 2026 · ₹1,41,999 · 3 sales" (03 · E1).
  - Types use `sharePcts`.
- [x] **Step 4: Tabs and tables.**
  - The first tab comes from `defaultTab`.
  - Owed rows are `owedDeals` → `owedStatus` → `compareOwed`. Only `filledOwedId`'s Mark paid is filled. `looksPaid` is true when a `PaymentHintDto` exists for the deal and `paymentDetection` is on; the chip and the side sheet show its amount, TDS and source ("Bank email, 4h ago").
  - An owed row's ⋯ holds Open deal, Open conversation and, for an issued invoice with no `sentAt`, Mark as sent.
  - Columns: Brand or client, For, Invoice, Status, Due, Amount (with "with GST" or "fee") and the one action (04 · A). The totals line follows 04 · E.
  - Sales: 05 · A columns, with TDS under the sale and the invoice number. ⋯ holds Open deal, Open conversation, Edit sale and Delete sale (05 · C). Show 25, then "Show all N".
  - Brands and clients: shares, and Paid within or "Not tracked" (06 · A–B). For a month, Paid within is the average of that brand's entries' `daysToPay`, "Not tracked" when none has one; for a year it's `RevenueBrandRow.avgDaysToPay`.
  - Filter by type and search act on the open tab (04 · F, 05 · F).
- [x] **Step 5: Page states** (02 · A1–A9): skeletons in each part's own shape; "Couldn't load Revenue" without a cache; with a cache, a toast "Couldn't refresh Revenue · Try again"; offline, a grey banner and every write off.
- [ ] **Step 6: Phase check.** _(typecheck, lint and tests pass; screenshots not taken: the dev server on :3100 was down and this session may not start one)_
  - Run `npm run typecheck`, `npm run lint` and `npm test`.
  - Take screenshots at 1366 × 768 of December (Owed open), November, one creator and first run.
  - Compare them with slices of 01, 02, 03, 04, 05 and 06. Everything above the first Owed row must fit on a 1366 × 768 screen (01 · A, the red 768 line).

## Phase 3: The side sheet, the actions and Year and tax

**Files:**
- Create in `components/revenue/`:
  - `revenue-side-sheet.tsx`: one component, three kinds: `deal`, `sale`, `brand` (07, 06 · C);
  - `year-view.tsx`, replacing `components/revenue-report.tsx`, which is deleted once nothing imports it (09).
- Modify:
  - `components/deal/reminder-sheet.tsx`: tones Gentle, Firm and Final, defaulting to `reminderTone`. Buttons are "Copy reminder" (outline) and "Draft in conversation" (ink), or "Copy reminder" alone without a conversation. "Mark reminded" becomes ⋯ → "I reminded them" (08 · C).
  - `components/deal/mark-paid-dialog.tsx`: the less and more cases (08 · A2–A3) and the "close the invoice" radio.
  - `components/invoices.tsx` (InvoiceSheet): "Save as draft" next to "Create invoice", and Finish invoice for a draft (08 · D).
  - `components/goal-editor.tsx`: Save goal is ink; "Remove goal" is a red link (08 · F).
  - `components/sale-sheet.tsx`: Edit sale with the day (05 · D, Pinned 6).
  - The Record a deal sheet: its button is emerald when "Already paid" is chosen, ink when owed (08 · E).

- [x] **Step 1: The side sheet** (07).
  - It opens from any row and from `?open=`. ↑/↓ move between rows; Esc returns focus to the row.
  - Its filled button is the next step: emerald Mark paid only when Docky backs it, otherwise ink (Remind, Create invoice).
  - It shows the deal's history from `deal-history.ts`. Open deal and the deal's pieces hide while `dealsWorkspace` is off.
- [x] **Step 2: Mark paid and Not this payment?** (08 · A–B).
  - Toast: "Marked ₹66,080 paid · ₹56,000 is in December's revenue", with Undo for 5 s.
  - Then the row holds pale green for 2 s and folds (10 · A).
- [x] **Step 3: Remind** (08 · C, 10 · D).
  - Draft in conversation calls `generateDraft(threadId, { purpose: "payment_reminder", dealId, instruction: "Gentle" | "Firm" | "Final" tone words })` and goes to `/thread/<threadId>`, where the person edits and sends it. Nothing is sent from Revenue. The demo store's `generateDraft` must answer that purpose with a reminder in the chosen tone.
  - Copy reminder copies the text and records `via: "copied"`.
  - The row's sub line reads "Reminded Fri 18 Dec · today", "Reminder copied Fri 18 Dec" or "Reminded 3 times · last Tue 29 Dec".
  - Remind comes back when `canRemindAgain` is true.
- [x] **Step 4: Create invoice, Record a deal, Monthly goal, Edit sale, Delete sale, Export.**
  - Toast words are in each specimen's note in 08 and 05. Grep `toastR(` in `g05.cjs` and `g08.cjs`.
  - Deleting an invoice's sale says "Deleted Pune Run Expo's ₹24,000 sale · DM-2026-27-002 is open again".
- [x] **Step 5: Year and tax** (09).
  - Presets: FY 2026–27, FY 2025–26, Q1–Q4. A preset before the first sale or in the future is greyed, with the reason in its tooltip.
  - Months… opens a popover. A bad range shows "Pick a start before the end, two years at most."
  - The band: Earned, Invoiced before tax, GST you charged, TDS brands kept.
  - The Apr–Mar chart.
  - The tables: Brands and clients, By month ("April to June 2026 · No sales" folds into one row) and Invoices.
  - Gifts, the note for the accountant and the named CSV (Pinned 5).
- [ ] **Step 6: Phase check.** _(typecheck, lint and tests pass; screenshots and flag-off screenshots not taken: :3100 down)_
  - Run `npm run typecheck`, `npm run lint` and `npm test`.
  - Take screenshots of each sheet kind; Mark paid in the A1 and A2 cases; Remind; Create invoice; Record a deal paid and owed; FY 2026–27; Q3.
  - Turn `invoices`, `paymentDetection`, `dealsWorkspace` and `revenueReports` off one at a time in Settings → Previews and screenshot each (02 · C).
  - Compare with slices of 07, 08 and 09.

## Phase 4: Phone, motion and the end-to-end pass

**Files:** the `components/revenue/*` files above, `globals.css` if a class is missing, and the e2e specs that open `/ledger`: `tests/e2e/demo-ux.spec.ts`, `desk-and-reports.spec.ts`, `deals.spec.ts`, `invoices.spec.ts` and `visual-polish.spec.ts` (grep `ledger` to confirm the list).

- [x] **Step 1: Phone, under 768 px** (11).
  - The header keeps the "Revenue" title; Record a deal and ⋯ hold Export and Monthly goal.
  - The band is 2 × 2. The tabs are a segmented control, and rows replace tables: name, one line, amount and its kind, status and one button.
  - The side sheet, dialogs and ⋯ menus rise from the bottom with full-width buttons.
  - Year and tax presets scroll sideways.
  - Between 768 and 1199 px the desk layout stays, with the band in 2 × 2.
- [x] **Step 2: Motion** (10 · E).
  - Money counts up over 800 ms only when money changed (`MoneyCounter` `countId` per figure and month).
  - Month, tab and creator changes cross-fade over 140 ms.
  - Rows fold over 340 ms; sheets use `--ease-dd-sheet`.
  - Bars grow on first load only.
  - Reduced motion swaps values with no counting and nothing sliding.
- [x] **Step 3: Keyboard and screen readers** (12 · G): bars and tiles are buttons with full names; tabs, then rows; Enter opens the sheet.
- [ ] **Step 4: End to end.** _(specs that open /ledger updated by reading them and typechecked, not run: :3100 down)_ Run the specs above once against :3100 and update the selectors and words they expect. Don't add specs.
- [ ] **Step 5: Final check.** _(typecheck, lint and tests pass; screenshots not taken: :3100 down)_
  - Run `npm run typecheck`, `npm run lint` and `npm test`.
  - Take screenshots at 390 × 844 of the top, Owed, a sheet, Mark paid and Year and tax, and at 1366 × 768 of December again. Compare them with slices of 11 and 01.
  - Report:
    - which checks ran and their results;
    - whether the migration was applied;
    - any deviation from the guide, with its sheet ID;
    - the follow-up for This week and Coaching and courses (Pinned 3).
