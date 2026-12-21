# Today redesign Implementation Plan

> **For agentic workers:** Work through this plan phase by phase, in order. Steps use checkbox (`- [x]`) syntax: tick each one in this file as you finish it, so a later session can resume. **Do not commit.** The user has not approved commits for this branch.

**Goal:** Build Today as the approved design guide draws it: Docky's finds in the Deals card, deal to-dos in Tonight, Mark paid with TDS and part payments, the money chart without dashed lines, three strip cells in the Deals words, This week from the Deals data, every page state, a light live refresh, and the phone and tablet layouts.

**Architecture:** Today keeps its page (`apps/web/src/app/page.tsx`) and its parts (`components/tonight.tsx`, `today-finds.tsx`, `today-money.tsx`, `today-lists.tsx`, `docky-brief.tsx`). The rules move into pure, tested functions in `apps/web/src/lib/` (`today-deals.ts` is new; `docky-brief.ts`, `today-finds.ts`, `today-money.ts` and `today-week.ts` change). Wherever Today shows something the deal page also shows, it reuses the Deals rules, words and components instead of writing its own. Today needs no new tables, routes or migrations.

**Tech Stack:** Next.js 16 App Router (client components), React, Tailwind 4 with the tokens in `apps/web/src/app/globals.css`, lucide-react icons, Vitest, Playwright.

**Spec:** the Today design guide, `docs/redesign/2026-12-17-today-design-guide/README.md`, and its 11 sheets. Its five decisions are settled, so build them as drawn.

- Readable slices of every sheet, 1100 px tall, are in `D:\code\.tools\tmp\mockups\today-guide\slice-gNN-i.png`. Open them with the Read tool: the full sheets are too tall to read.
- The exact words of every specimen are in the source scripts beside them, `gNN.cjs`, with the shared parts in `tkit.cjs`. Grep these scripts instead of guessing words from a picture.
- In this plan, "04 · B7" means sheet 04, specimen B7.

## When to start

Start only once the Deals plan (`docs/superpowers/plans/2026-12-17-deals-redesign.md`) is finished and its checks pass. At the very least, its Tasks 1 to 15 must be ticked. Today reuses what those tasks make: `nextUp`, `dealMoneyFact`, `nextUpRows`, `comingUp`, `homeFigures`, `MarkPaidDialog`, `ReminderSheet`, `DateChip`, `CoverTile` and `DockyNoticed`.

To check:

```bash
cd /D/code/dealdock-app && grep -c '^- \[ \]' docs/superpowers/plans/2026-12-17-deals-redesign.md
```

It must print 0, or show only steps from Tasks 16 to 22 still open. If anything earlier is open, stop and report.

## Running beside the other build (18 December)

The Today and Inbox builds run at the same time, in this same folder, as two agents. Neither agent can see the other's work as it happens. This section overrides anything else in this plan about servers and start order.

- **Files each build owns.** Don't edit a file the other build owns.
  - Today owns:
    - `app/page.tsx`;
    - `components/tonight.tsx`, `components/today-*.tsx` and `components/docky-brief.tsx`;
    - `lib/today-*.ts`, `lib/docky-brief.ts`, `lib/keyboard.ts` and `lib/live-refresh.ts`;
    - every `components/deal/*` and Deals `lib/` file the Today plan names.
  - Inbox owns:
    - `app/(desk)/**` and `app/review/page.tsx`;
    - `components/inbox-*.tsx`, `components/inbox/**`, `components/thread/**`, `components/conversation.tsx`, `components/comment-leads.tsx`, `components/deal-brief.tsx` and `components/shortcuts.tsx`;
    - `lib/inbox-*.ts`, `lib/read-state.ts`, `lib/next-step.ts` and `lib/comment-leads.ts`;
    - `packages/core/src/next-step.ts` and `packages/core/src/approval-signal.ts`;
    - `apps/api/src/routes/threads.ts`.
  - The Inbox build only imports `components/deal/*`, never edits it. If it needs a change there, it writes it under Deviations.
- **Shared files: add, don't rewrite.** These are `lib/api-store.ts`, `lib/demo-data.ts`, `lib/demo-store.ts`, `lib/demo-reads.ts`, `lib/format.ts`, `globals.css`, `packages/core/src/index.ts`, `DESIGN.md` and `ARCHITECTURE.md`.
  - Add new functions, demo records or classes. Never reorder, reformat or rename what's there.
  - Read the file again right before every edit: the other build may have changed it.
  - When you bump the demo session version, bump it by one from the value in the file at that moment.
- **Live refresh comes first.** The Today build makes `lib/live-refresh.ts` and `appStore.refreshLive()`, with their tests, before anything else (the Today plan's Phase 3, "Live updates", built early). The Inbox build uses them in its Phase 2. If they aren't there yet, it builds the rest of Phase 2 and wires the refresh in last.
- **One demo server.**
  - The main session has started a demo server at http://127.0.0.1:3100. Use it for screenshots and e2e, with `E2E_BASE_URL=http://127.0.0.1:3100 E2E_START_WEB=false E2E_DEMO_PRODUCT=true E2E_REAL_PRODUCT=false`.
  - Never start, restart or stop a server (Next refuses a second `next dev` in `apps/web`).
  - If the server stops answering, say so in your report and carry on with the work that doesn't need it.
- **Checks.**
  - While working, run only your own test files.
  - At the end of a phase, run `npm run typecheck`, `npm run lint` and `npm test` once. If something fails only in a file the other build owns, or in a shared file's part the other build added, record it in your report and go on. Don't fix it.
  - Run only your own e2e specs. The main session runs the full demo suite once both builds finish.

## How to work quickly

This plan has four phases, not many small tasks. The time goes into code, test runs and screenshots, so keep those lean:

- **While you work,** run only the test file you're changing, for example `npx vitest run test/today-deals.test.ts` from `/D/code/dealdock-app/apps/web`.
- **At the end of each phase,** run the full `npm run typecheck`, `npm run lint` and `npm test` once, and take one set of screenshots.
- **Don't write your own words or rules for something the deal page already shows.** Call the Deals helper and keep its words, even where a mockup on the Today sheets reads slightly differently. The guide's own rule is "same words and buttons as the deal page".
- **Test the pure functions, not the components.** Components are checked on screenshots against the slices.

## Global Constraints

These come from `AGENTS.md`, the Deals plan and the Today guide. They apply to every phase.

- **Nothing sends without a person.** Approve & send and Send reminder go through the existing draft and send routes after a person approves, and wait out the undo window (5 s by default, 10 or 20 s in Settings). Offline, nothing queues. No new code path sends anything.
- **Imports.** The web never imports `@dealdock/ai` or `@dealdock/messaging`. `npm run lint` checks this.
- **Money is integer minor units (paise),** never floats. Format with `formatMoney`, `formatMoneyExact` and `MoneyValue`.
- **Flags:**
  - The web reads them with `useFeature` / `useFeatures`, and a part whose flag is off disappears completely: no dead buttons, and no empty states that point at it.
  - What each flag removes is the README's flags table. Test both states of every flag you touch.
- **Colour means something:**
  - emerald for money that arrived, and only for buttons that record money (Mark paid, Record the deal when it's money);
  - amber for late or needs you;
  - violet for the brand;
  - blue for ready to post;
  - orange for Docky;
  - red only for real urgency (the reply clock's last 10 minutes) and destructive actions. Late is amber, never red.
- **One filled button per card.** It's ink for work, or emerald when it records money. Everything else is outlined or a ghost button.
- **No dashed or dotted lines for data.** The progress ring's `strokeDasharray` is how the ring is drawn, not data, so it stays.
- **Look and layout:**
  - No right panel on Today. No "+" in the top bar. Every button says what it does.
  - Docky's art comes only from `/public/docky/*`.
  - Instagram shows its glyph and email a mail icon, never the Gmail logo.
- **Motion** uses the tokens in `globals.css` and the README's motion table. Respect `prefers-reduced-motion`.
- **Machine and environment:** the same as the Deals plan's "Machine and environment" section.
  - Node 22 is at `/d/code/.tools/node_modules/node/bin/node.exe`.
  - Prefix test and tsc runs with `TMP=/d/code/.tools/tmp TEMP=/d/code/.tools/tmp`.
  - Run vitest from `/D/code/dealdock-app/...` with a capital D.
  - Files use CRLF line endings.
  - Don't stop programs you didn't start. If no demo server runs on :3100, start one, use it, and stop it when you finish.
  - Before loading a page, set the localStorage key `dealdock-demo-previews` to turn every preview on. Write screenshots under `D:\code\.tools\tmp\today-build-shots\<phase>\`.
  - Don't edit `apps/web/AGENTS.md`. Don't touch `.claude/` or `.env`.
- **Checks:** report exactly which checks ran and their results. `npm run test:integration` and `npm run test:browser` need Postgres, Redis and a browser: never claim them unless they ran.

## Review Focus

Each line is pinned by a test in the phase named.

1. **A late payment that was just reminded.**
   - An invoice whose `lastRemindedAt` is 2 days old stays off Tonight, but stays amber in Owed to you. At 4 days old it comes back to Tonight.
   - With `invoices` off, the old conversation rule decides instead.
   - (Phase 1)
2. **A payment find with TDS, without TDS, and short.**
   - ₹60,480 plus ₹5,600 TDS closes the ₹66,080 invoice and adds the ₹56,000 fee to the found bar.
   - ₹66,080 with TDS 0 closes it too.
   - ₹30,000 with "Only part arrived" counts ₹25,424 (`partRevenueMinor` 2_542_372) and leaves "₹36,080 still owed".
   - (Phase 1 for the maths, Phase 2 for the dialog)
3. **A gifted deal and a cancelled deal.** Neither ever shows in Owed to you, a late reminder, a deal to-do or a money-due row in This week. (Phase 1)
4. **A live refresh while the person is typing.**
   - A draft being edited in Tonight is never replaced or moved. New items wait behind "1 new for tonight".
   - Nothing refreshes while the page is hidden or offline.
   - A failed refresh keeps the last data and shows nothing.
   - (Phase 3)
5. **A flag turned off mid-session.**
   - `invoices` off: Remind has no Mark reminded, payment finds open the deal-level paid sheet, and there are no invoice finds.
   - `dealsWorkspace` off: no deal to-dos in Tonight, and Deals in progress replaces This week.
   - Every optional flag off: the page is still whole (02 · D1).
   - (Phase 1 for the pure parts, Phase 4 end to end)

## What Today reuses from Deals

| Today needs | Use | From |
|---|---|---|
| Is a payment late, and how much | `dealPill`'s late rule, `dealMoneyFact` | `@dealdock/core` (`deal-view.ts`, `deal-money.ts`) |
| A deal's to-dos | `nextUp(deal, now, { invoices, brandReview })` | `@dealdock/core` |
| A to-do's words, chip and button | `nextUpRows(deal, items, ctx)` | `apps/web/src/lib/next-up-rows.ts` |
| Date chip words, stage words | `dateChipWords`, `pieceStateWords`, `weekdayDay`, `contactNameOf` | `apps/web/src/lib/deal-words.ts` |
| Mark paid with TDS and part payments | `MarkPaidDialog({ paying, ctx, onClose })` with `MarkPaid { deal, invoice, tdsMinor, source }` | `components/deal/mark-paid-dialog.tsx` |
| Mark paid without invoices | `PaidSheet` | `components/deals.tsx` |
| Reminder to copy, Mark reminded | `ReminderSheet({ deal, invoice, ctx, onClose })`, `appStore.markInvoiceReminded` | `components/deal/reminder-sheet.tsx`, `lib/api-store.ts` |
| How a brand approval arrived | the Brand approved popover | `components/deal/brand-approved.tsx` |
| A piece's cover and badge, date chips | `CoverTile`, `DateChip` | `components/deal/` |
| Deep links into a deal | `searchFor(pieceId, tab)` | `apps/web/src/lib/deal-page.ts` |
| In talks | `talkingThreads(threads, deals)` | `apps/web/src/lib/deals-list.ts`. Import it from there: it is already shared, so don't move it. |
| Owed, late and In talks figures | `homeFigures(...)` | `apps/web/src/lib/deals-home.ts` (Deals Task 15) |
| This week's rows | `comingUp(deals, now, 7)` | `apps/web/src/lib/deals-home.ts` |
| Tax percent | `taxPercentOf(profile)` | `@dealdock/core`. Grep the Deals pages for how they get the profile. |
| Test fixtures | `expo()`, `NOW`, `TZ`, `ctx`, `invoice()`, `review()` | `apps/web/test/expo-fixture.ts` |

If one of these is named differently once the Deals build finishes, use what it built and note the change in your report.

---

## Phase 1: Rules and the demo world (pure, tested)

**Files:**
- Create `apps/web/src/lib/today-deals.ts`.
- Modify:
  - `apps/web/src/lib/docky-brief.ts`, `today-finds.ts`, `today-money.ts` and `today-week.ts`;
  - `apps/web/src/lib/demo-data.ts` and `demo-store.ts`, only where the demo misses a guide fact.
- Test:
  - `apps/web/test/today-deals.test.ts` and `apps/web/test/today-demo.test.ts` (new);
  - `apps/web/test/docky-brief.test.ts` and `apps/web/test/today.test.ts` (update).

**Interfaces** (new or changed):

```ts
// lib/today-deals.ts
export interface LatePayment { deal: DealDto; invoice: InvoiceDto | null; owedMinor: number; dueAt: string; daysLate: number }
/** Oldest due first. Late means exactly what dealPill calls payment_late; with invoices off, invoices are ignored and the deal-level rule applies. */
export function latePayments(deals: readonly DealDto[], now: number, opts: { invoices: boolean; timeZone: string }): LatePayment[];
/** True when the invoice's lastRemindedAt is under REMINDED_DAYS (3) old; with no invoice, the existing conversation rule (remindedRecently). */
export function remindedLately(late: LatePayment, threads: ReadonlyArray<{ id: string; previewOutbound: boolean; lastMessageAt: number }>, now: number): boolean;
export interface DealTodo { deal: DealDto; item: NextUpItem }
/** Across open deals, the nextUp items of rank 2–4; the one with the earliest `at` (then the lowest rank). Null when none, or when dealsWorkspace is off (the caller passes no deals then). */
export function dealTodoForTonight(deals: readonly DealDto[], now: number, flags: { invoices: boolean; brandReview: boolean }): DealTodo | null;

// lib/docky-brief.ts: BriefItem.id gains "deal_todo"; BriefItem gains
//   invoiceId?: string; invoiceNumber?: string; daysLate?: number; pieceId?: string; nextUp?: NextUpItem; chip?: { words: string; tone: "neutral" | "waiting" };
// dockyBrief's input replaces `deals` and `reminded` with:
//   late: readonly LatePayment[];               // already without the reminded ones
//   dealTodo: { deal: DealDto; row: NextUpRow } | null;   // row = nextUpRows(deal, [item], ctx)[0]
// Order: reply, the most overdue payment, the deal to-do, reconnect, follow-ups, the other late payments, check. PLAN_MAX stays 5; tonightPlan keeps 3 when a reply leads.

// lib/today-finds.ts
//   The "invoice" find gains invoiceKind: InvoiceKind and comes from nextUp's invoice_to_create (advance, balance or full).
export function orderFinds(finds: readonly ReadyFind[]): ReadyFind[]; // money first (payment, agreed, invoice) by the money they move, biggest first; then post, brand, usage, results; stable
//   confidence(find) returns null for brand, invoice, usage and results (facts); payment, post and agreed keep Sure or Likely.
//   revenueDelta(payment find): the fee share of what arrived (gross = received + TDS); the whole invoice gives its subtotal.

// lib/today-money.ts
export function paceMinor(earnedMinor: number, series: Pick<MonthSeries, "days" | "today">): number; // Math.round(earned * days / today)
export function chartLabels(input: { earnedMinor: number; paceMinor: number; foundMinor: number }, compact: (minor: number) => string): { today: string; pace: string; found: string | null };
export interface StripFigures {
  inTalks: { minor: number; count: number };
  agreed: { minor: number; count: number; dueThisWeek: number };
  owed: { minor: number; lateMinor: number; lateBrand: string | null; nextDue: { at: string; brand: string } | null };
}
/** Owed and late come from homeFigures (so Today and the Deals home agree); In talks from talkingThreads; Agreed from moneyPipeline. */
export function stripFigures(input: { threads: readonly DemoThread[]; deals: readonly DealDto[]; ledger: ReadonlyArray<{ amountMinor: number; closedAt: string; igAccountId: string }>; now: number; timeZone: string; taxPercent: number }): StripFigures;

// lib/today-week.ts: weekRows replaces weekEvents (weekDays stays)
export interface WeekRow {
  day: string;                                   // the weekDays key it sits under
  kind: "results" | "live" | "deadline" | "review_closes" | "money_due" | "rights_end" | "session" | "followup" | "late_todo";
  dealId: string | null; pieceId: string | null; at: string;
  title: string; detail: string;
  chip: { words: string; tone: "neutral" | "waiting" | "review" | "info" | "money" | "docky" } | null;
}
export function weekRows(input: { deals: readonly DealDto[]; followUps: ReadonlyArray<{ id: string; name: string; drafted: boolean }>; now: number; timeZone: string; locale: string; money: MoneyContext; flags: { invoices: boolean; brandReview: boolean } }): WeekRow[];
```

**This week's rows** (08 · A4) come from `comingUp(deals, now, 7)`, one row per piece, plus two kinds that sit on today:

- follow-ups, on one row: "Follow up: PeakFuel, Urban Loom" · "A nudge is drafted for each";
- late to-dos: a `piece_due` item whose `at` is before today, with an amber "N days late" chip.

The rows read like this (the specimen words):

| Kind | Title | Detail | Chip |
|---|---|---|---|
| late to-do | Send the session outline | The Founders Circle · you said Tue 15 | amber "1 day late" |
| results | Reel 1 results due | Pune Run Expo | the piece's stage chip ("Live") |
| live, not approved | Reel 2 goes live | 6 pm · Pune Run Expo | violet "Not approved" |
| live, approved | Reel 2 goes live | 6 pm · Pune Run Expo | blue "Ready to post" |
| session | Session | 10 am · The Founders Circle | the piece's stage chip ("To make") |
| review link closes | Review link closes | Reel 2 · Pune Run Expo | violet "Round 2" |
| money due | ₹66,080 due | Balance · Pune Run Expo | orange "Looks paid" when a hint matches |

Stage chip words come from `pieceStateWords`.

- [x] **Step 1: Write the failing tests** in `today-deals.test.ts` and the updated files. Use `expo-fixture.ts`, with now = Wed 16 Dec 2026, 21:47 IST (`2026-12-16T16:17:00Z`) unless a case needs otherwise.
  - **`latePayments`:**
    - a TeaLeaf deal with invoice DM-2026-27-001, total 7_080_000, due Thu 10 Dec → `owedMinor` 7_080_000, `daysLate` 6;
    - a part-paid late invoice owes total − paid gross;
    - gifted (amount 0) and cancelled deals → `[]`;
    - with `invoices: false`, an `invoiced` deal past `dueAt` is late with `invoice: null`.
  - **`remindedLately`:** `lastRemindedAt` 2 days old → true; 4 days old → false; no invoice → the conversation rule.
  - **`dealTodoForTonight`:**
    - Expo alone → the `approval_blocks_post` item for Reel 2;
    - Expo plus a Founders Circle deal whose non-content piece "Send the session outline" was due Tue 15 → the outline's `piece_due` (the earlier `at`);
    - rank 1 and ranks 5–8 never count;
    - a cancelled deal gives none.
  - **`dockyBrief` order:** with a reply, two late payments, a deal to-do, a reconnect and follow-ups → ids `["reply", "overdue", "deal_todo", "reconnect", "followup"]`. The overdue item carries `invoiceNumber` "DM-2026-27-001" and `daysLate` 6. The deal to-do's `title` equals `nextUpRows(...)[0].title`, and its detail starts with "Pune Run Expo · ".
  - **`tonightPlan`** (rule 2): keeps 3 items when a reply with a draft leads, and 5 when a reply without a draft or anything else leads. Messages to check stay out unless they're all there is.
  - **`orderFinds`:** a payment, a post and a usage find come out payment, post, usage. Two money finds come out biggest first.
  - **`confidence`:** `null` for brand, invoice, usage and results.
  - **`revenueDelta`:**
    - Expo's balance hint, ₹60,480 with `tdsMinor` 560_000 → 5_600_000;
    - ₹66,080 with TDS 0 → 5_600_000;
    - a ₹30,000 part → 2_542_372.
  - **The invoice find:** Expo with only the advance invoiced and every piece live → kind `balance`. A new deal with `advancePercent` 30 and no invoice → kind `advance`.
  - **The money card:**
    - `paceMinor(32_599_900, { days: 31, today: 16 })` → 63_162_306;
    - `chartLabels` → "Today ₹3.3L", "On pace for ₹6.3L", and "+₹1.3L found" for 13_000_000 found (null when 0).
  - **`stripFigures` on the demo-like fixtures:** owed 13_688_000 (TeaLeaf 7_080_000 + Expo 6_608_000), late 7_080_000, `lateBrand` "TeaLeaf". Without TeaLeaf, `nextDue` is Tue 29 Dec, Pune Run Expo. `inTalks.count` equals `talkingThreads(threads, deals).length`.
  - **`weekRows`:** every row in the table above, in day order. One row per piece: no "2 reels go live". Nothing comes from gifted or cancelled deals.
- [x] **Step 2: Write `today-demo.test.ts`.** Load the demo the way `apps/web/test/demo.test.ts` does, and assert the guide's facts at the guide's clock:
  - TeaLeaf's ₹70,800 invoice DM-2026-27-001 is 6 days late, has a conversation, and has never been reminded;
  - Pune Run Expo matches the Deals plan's Task 9: balance DM-2026-27-003 of ₹66,080, due Tue 29, with a ₹60,480 payment hint whose `tdsMinor` is 560_000;
  - The Founders Circle is agreed at ₹50,000, with "Send the session outline" due Tue 15 and a Session on Sat 19 at 10 am;
  - follow-ups are due for PeakFuel and Urban Loom, each with a draft;
  - @ira.wanders is `token_expired`;
  - the monthly goal is ₹4,00,000;
  - December's revenue is ₹3,25,999.

  Add only what the demo misses. Change nothing the Deals demo tests pin.
- [x] **Step 3: Run them and see them fail.**
- [x] **Step 4: Implement** the functions and the demo facts. Then switch `page.tsx` to the new inputs (`latePayments` with `remindedLately`, `dealTodoForTonight`, `orderFinds`), keeping the current components for now.
- [x] **Step 5: Run the tests and see them pass.** Then run `npm run typecheck`, `npm run lint` and `npm test`.

## Phase 2: Tonight and Docky's finds

**Files:** `components/tonight.tsx`, `components/today-finds.tsx` and `app/page.tsx`. Also, to share rather than copy, two Deals files:

- `components/deal/next-up.tsx`: export its row view as `NextUpRowView({ row, onAction })`.
- `components/deal/docky-noticed.tsx`: export its find body (source, quote, why, "what changes", buttons) as `FindBody`.

Keep both components' props and the Deals tests green.

**Tonight** (sheet 04):

- **Up next rows** (04 · A) use `NextUpRowView`: words, a `DateChip` (amber when late) and one outlined button.
  - The late payment row reads "Remind TeaLeaf" · "₹70,800 · invoice DM-2026-27-001" · "6 days late".
  - The reconnect row reads "Reconnect @ira.wanders" · "replies paused" · "N DMs waiting". The DM count is the `needsYou` threads on that account. Add "since Mon" only if the account carries when it stopped.
- **The deal to-do** follows 04 · B7 in focus and 04 · B8 in Up next. Its buttons do the deal page's step:

  | Step | What happens |
  |---|---|
  | `copy_review_link` | Copies the link. "Brand approved" sits beside it and opens the how-it-arrived popover. |
  | `share`, `share_next` | Opens the deal at that piece's Brand review tab (`searchFor`). |
  | `checklist` | Opens the Before you post tab. |
  | `mark_done` | Calls the existing deliverable update. |
  | `create_invoice` | Opens `InvoiceSheet`. |

  When a deal to-do is first, Docky's line uses 03 · B "deal work": "Reel 2 needs Riya's approval before Saturday's post." That sentence replaces the plan sentence, but only when the to-do blocks a post.
- **Remind** (04 · D1, D2):
  - When the deal has a conversation, use the existing draft flow. Once that send succeeds, call `appStore.markInvoiceReminded(invoiceId)` when there is an invoice.
  - Without a conversation, open `ReminderSheet`: Copy message, plus Mark reminded.
  - With `invoices` off, there's no Mark reminded.
- **The reply clock** follows rule 5. The current `timerTone` and `timerText` may already do it: pin that with tests rather than rewriting.
- **After Approve & send** (04 · E3): the item leaves (340 ms) and Docky hops once.
- **A failed send** (02 · C4): the item comes back to the top with its draft, and the toast says nothing was sent.
- **First run** (02 · A1): Tonight's empty state reads "Once Instagram is connected, I'll plan your evenings." It has no button.

**Docky's finds** (sheet 06):

- **The card** (06 · A): one find open, with its source, quote, why and "what changes", using `FindBody`. It has one filled button. The rest sit one line each, in `orderFinds` order.
- **Words.** Guesses show Sure or Likely bars; facts show none. Each kind's words are 06 · B1–B8. These two are fixed:
  - "₹60,480 + 10% TDS (₹5,600) = invoice DM-2026-27-003";
  - "Is this Reel 2 for Pune Run Expo?"
- **Apply opens the same thing as on Deals:**
  - a payment with an invoice → `MarkPaidDialog`, with `tdsMinor` from the hint and the source row; part payments and Close it anyway work as on Deals;
  - a payment without an invoice, or with `invoices` off → `PaidSheet`;
  - agreed → `DealSheet`;
  - invoice → `InvoiceSheet` with the kind set;
  - post → the existing confirm;
  - brand, usage and results → their existing actions.
- **Not this** is offered on guesses only. It asks why (06 · D2), then dismisses through the existing route, with Undo (restore). Facts keep their sheet's secondary action.
- **The card leaves the page** when nothing is left (06 · D3).
- **See all** opens in place (06 · C), and the primary pitch action reads "Review pitch".

Steps:

- [x] **Step 1: Add tests for the words that are new here.** Put the deal-work line part in `todayLine` (a new `todo` input), and test that it appears only when the first deal to-do is `approval_blocks_post`. Test the remind-row detail with and without an invoice.
- [x] **Step 2: Build Tonight and the finds card.** Take desk screenshots of Tonight and the finds card, and compare them with `slice-g04-*` and `slice-g06-*`.
- [x] **Step 3: Run `npm run typecheck`, `npm run lint` and `npm test`.**

## Phase 3: Money, the lists, page states, live updates

**Files:**
- Modify `components/today-money.tsx`, `components/today-lists.tsx`, `components/docky-brief.tsx` and `app/page.tsx`.
- Add `refreshLive()` to `lib/api-store.ts` and to `lib/demo-store.ts`, where it is a no-op.
- Create `lib/live-refresh.ts`, with tests in `apps/web/test/live-refresh.test.ts`.

**The money card** (sheet 05):

- Solid lines: the goal in white at 42%, the pace in green, and the found amount as an orange bar with its chip. The labels come from `chartLabels`.
- The states A1–A6 use the footer words on the sheet:
  - "of your ₹4L goal · on pace for ₹6.3L";
  - "₹2.6L to go in 15 days" when nothing is found;
  - "Goal reached on Mon 14 Dec" and "₹70K past your ₹4L goal";
  - "No monthly goal yet" and "Set a monthly goal ›";
  - "Your first payment starts the line";
  - while loading the card stays dark; a failed refresh keeps the last total and hides only the chart.
- B1: the goal popover saves with `appStore.setGoal`, and its note is "Fees only, without GST, the way Revenue counts it."
- B2: hovering shows each payment with its date, amount, who, and the total so far. Arrow keys move between payments.
- B3: recording a find moves its amount from the orange bar into the line over 520 ms.

**Where the money is** (07 · A): three cells from `stripFigures`.

| Cell | Opens | Shows |
|---|---|---|
| In talks | the Inbox | the low estimates with "+", and "N conversations" |
| Agreed, in progress | Deals | "N deal · N due this week" |
| Owed to you | Deals sorted by money owed | "₹70.8K late · TeaLeaf" in amber, or "next due Tue 29 · Pune Run Expo" |

The sheet's "16 conversations" is a sample: the count is `talkingThreads`.

**Reply next** (07 · B) follows rule 11:

- biggest first, with follow-ups due after them;
- at most 7 rows, then "N more in your inbox";
- leave out a mark that repeats the next step beside it;
- filter chips show counts; an empty filter says why and offers Biggest first.

Pin the row selection as a pure helper with a test.

**This week** (08 · A): `weekRows`, rendered with `CoverTile` covers and stage chips.

- Today is in ink, with one dot per day coloured by kind.
- Tapping a day shows only that day; tapping it again shows the week.
- With nothing due: "Nothing due in the next seven days."
- With `dealsWorkspace` off, Deals in progress takes its place (08 · A5).

**Finish setting up** (08 · B): the six steps and their words from `g08.cjs` (`SU`), and the states B1–B6.

**Page states** (sheet 02):

- **First run** (A1): the hero's primary action is Connect Instagram, using the setup step's link, instead of a disabled Record a deal.
- **Loading** (B1, B2): skeletons in the real layout, with parts appearing in the sheet's order.
- **Failures:**
  - C1, the whole page: keep the existing `ErrorState`.
  - C2, offline (`useOnline` from `lib/keyboard.ts`): a dark bar above the hero reads "You're offline. Today shows what was here at {time}. Approve & send waits until you're back: nothing is queued." with Retry. Approve & send is dimmed and says why on hover; Edit still works.
  - C3, one part fails: that card keeps its place and its last numbers, and says what's missing, for example "Docky couldn't check for payments just now."
- **A team** (E1, E2): Roster shows whose inbox, through the existing creator chips.
- **Greetings** (F1) by the hour.

**Live updates** (09 · G, rule 15):

```ts
// lib/live-refresh.ts
export const LIVE_REFRESH_MS = 60_000;
export function shouldRefresh(input: { visible: boolean; online: boolean; inFlight: boolean; lastAt: number; now: number; focused: boolean }): boolean; // on focus, or 60 s since the last one; never hidden, offline or in flight
export function useLiveRefresh(enabled: boolean): void; // calls appStore.refreshLive(); never throws; failures keep the last data and show nothing
export function holdNewItems(shownIds: readonly string[], next: readonly BriefItem[], editing: boolean): { shown: BriefItem[]; waiting: number }; // while editing, new items wait; the shown ones keep their place
```

- `refreshLive()` refetches through the existing private `refreshParts` the parts Today reads (threads, dashboard and ledger), and marks deals, payment hints and post suggestions stale. It never sets the snapshot's `state` to `loading`.
- While a Tonight draft is being edited, `holdNewItems` keeps the plan steady and a "1 new for tonight" pill waits at the top of the card.

Steps:

- [x] **Step 1: Write the failing tests:**
  - `shouldRefresh`: focus, 60 s, hidden, offline, in flight;
  - `holdNewItems`: editing holds new items and counts them; not editing lets them in, in their place;
  - Reply next's row selection: 7 rows, then "N more"; a repeated mark is dropped.
- [x] **Step 2: Build the money card, the strip, Reply next, This week, setup, the page states and the live refresh.** Take desk screenshots, including offline and first run, and compare them with `slice-g02-*`, `g05-*`, `g07-*` and `g08-*`.
- [x] **Step 3: Run `npm run typecheck`, `npm run lint` and `npm test`.**

## Phase 4: Phone, tablet, motion, access, flags

**Phone and tablet** (sheet 10):

- On desks (1024 px and up), the layout stays as rule 1 says: Tonight beside the money card, and Reply next beside the side column.
- On a 390 px phone, the order is rule 1 with nothing hidden.
- Row actions open bottom sheets above the tab bar.
- A Tonight row opens in place.
- Filter chips scroll and never wrap.
- The tablet at 820 × 1180 is one column beside the app rail.

**Motion** (09 · H) follows the README's motion table: one Docky moment at a time, and the final states under reduced motion.

**Access** (11 · H):

- the tab order follows reading order;
- chips and the chart work by keyboard;
- sheets trap focus, and Esc closes them;
- colour is never the only signal: late also says "late".

**Flags:** both states of every row in the README's flags table.

- [x] **Step 1: Add the flag tests** in the web tests, following the existing flag tests:
  - every optional flag off, the page is whole (02 · D1);
  - `invoices` off: no invoice finds, no Mark reminded, and payment finds open `PaidSheet`;
  - `dealsWorkspace` off: no deal to-do, and Deals in progress instead of This week;
  - `paymentDetection` / `postDetection` off: those finds are gone;
  - `brandReview` off: no brand finds, and no brand approvals in the line;
  - `draftQueue` off: "Open inbox" instead of "Review N drafts";
  - `creatorKnowledge` off: no About step in setup.
- [x] **Step 2: Build the phone and tablet layouts, motion and access.** Take screenshots at 390 × 844 and 820 × 1180, and compare them with `slice-g10-*`.
- [x] **Step 3: Final checks.**
  - Run `npm run typecheck`, `npm run lint` and `npm test`.
  - If they can run, also run the demo browser specs against :3100, as the Deals plan describes.
  - Report:
    - which checks ran, with their results;
    - every place you kept the Deals words over a mockup's words;
    - anything left open.

## Deviations

- Live refresh (`lib/live-refresh.ts`, `appStore.refreshLive()`) was built first for the Inbox build; Today calls `useLiveRefresh(true)`. In demo mode `refreshLive` does nothing.
- `BriefItem` carries `row?: NextUpRow` and `chip` instead of the plan's `nextUp`; `dockyBrief` also takes `reconnectWaiting`, and `todayLine` takes `todo`.
- `brandOf(deal)` (today-deals.ts) names the brand in finds and late payments, because `dealWith` gives the @handle once a deal has a conversation. `docky-brief.ts` and `today-deals.ts` import each other (used only at call time).
- Demo world: the Founders Circle deal has a late "Send the session outline" to-do and its session is always the next Saturday 10:00 in the demo time zone (it was a fixed offset that read "Mon 1:14 am"; pinned by a test at three clocks). The demo session `version` went from 5 to 6.
- `stripFigures` is wired: three cells, "Paid this month" is gone. The "Owed to you" cell opens `/deals` (the list has no sort-by-owed parameter yet). The found-today amount now lives only in the money card.
- The money card's "Goal reached on …" shows the day and month (14 Dec), not the weekday.
- Docky's finds keep one vertical list (open find tinted, ‹ › and "1 of N" in the header) rather than the sheet's two-column layout with "Also ready" on the right.
- Tonight order follows the rule (reply, most overdue payment, deal to-do, reconnect), so at today's demo clock the late "Send the session outline" to-do ranks above the reconnect row that sheet 01 shows.
- `nextUp` caps at 3 items, so an invoice find can be hidden by three higher-ranked items.
- Week deadline rows are folded into the live/session row of the same piece.
- Deals' words were kept where the Today mockups differ (stage chips, "Mark paid" dialog words, finds' invoice words).
- Not built as separate pieces: the 340 ms "item leaves" animation (the focus item keeps its existing rise-in) and a bottom-sheet variant for Not this (it uses the shared menu popover). The 520 ms found-bar rise and reduced-motion fallbacks are in `globals.css`.
- Existing demo specs were changed for the new words: `detection.spec.ts` (₹66,080 title, the Deals Mark paid dialog, advance invoice find, deal-page heading and button names that now use the @handle), `demo-ux.spec.ts` ("In talks, your creators' DMs"), `renewals-and-pipeline.spec.ts` ("Review pitch for …").

## Results

All four phases are built. Checks: `npm run typecheck` 15/15, `npm run lint` passed, `npm test` (turbo) 15/15 tasks (14 from cache); web unit tests 54 files, 496 tests; demo e2e specs run against :3100 on the chromium project: `today-redesign` (9), `detection` (7), plus the Today specs in `demo-ux`, `renewals-and-pipeline`. Axe passes on `/` at 1366 and 390 wide, with previews on and off. `test:integration` and `test:browser` were not run; the mobile Playwright project was not run.
