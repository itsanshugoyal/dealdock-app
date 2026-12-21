# Docky, onboarding and UX fixes: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring Docky into the app in fixed places, let a creator start with Instagram or Gmail (or both), and make Today, conversations and the Leak Scan match what dealdock.io promises, inside the existing design system.

**Architecture:** Web-first. Docky is one shared component plus one colour token; every Docky surface reads data the web already has. The two backend pieces are a Gmail inbox with no Instagram owner (db repos + email and onboarding routes) and a per-label breakdown in the Leak Scan summary. Demo mode mirrors both.

**Tech Stack:** Next 16 / React 19 / Tailwind 4 (web), Fastify + Prisma (api, db), Vitest, Playwright demo specs.

**Spec:** `docs/redesign/2026-12-12-docky-and-ux-plan.md` (sections 2–6; decisions in 6 and 8).

## Global Constraints

- Keep DESIGN.md v3: neutrals, Geist only, emerald only for money. No serif, no cream canvas, logo unchanged.
- One new colour family, `docky` (`docky`, `docky-ink`, `docky-tint`), only on Docky's own surfaces: never on money, never on a send button. Text in `docky-ink` passes AA (4.5:1) on `surface` and on `docky-tint` in both themes.
- Docky speaks only to the creator ("Docky · Only you can see this"); drafts stay "In your voice". He appears in fixed slots, at most one per screen, never pops over content, no guilt copy, no motion under `prefers-reduced-motion`.
- Nothing auto-sends; the worker gains no send capability; the web imports neither `@dealdock/ai` nor `@dealdock/messaging` (AGENTS.md).
- Money stays integer minor units.
- No new feature flag: Docky is a restyle; Gmail-only onboarding reuses Gmail's existing "configured" gate (`emailAccounts.available`). Morning brief and Ask Docky are out of this plan.
- Docky art: the site's poses arrive later from the founders. Until then `Docky` draws an SVG stand-in; real art plugs in through one map (`DOCKY_ART`).
- Copy follows DESIGN.md §6: plain, from the creator's side, no "AI", no exclamation-heavy celebration.

## Review Focus

1. A Gmail-only creator later connects Instagram: the inbox must join that creator (no second "creator" appears, Today doesn't switch to multi-creator wording). → Task 2, test `adopts an ownerless Gmail inbox when Instagram connects`.
2. A Roster workspace with no Instagram account tries to connect Gmail without choosing a creator: still refused with `ig_account_required`. → Task 2, test in `onboarding-routes.test.ts`.
3. Gmail is not configured on the deployment: the Connect step shows only Instagram and never a dead Gmail card. → Task 4, `onboarding-flow.test.ts` + demo spec.
4. Returning from Google to the old `?step=email` address (bookmarks, in-flight OAuth) lands on Connect with the connected state. → Task 4, `stepFromQuery("email")` test.
5. Today with nothing to do (no waiting money, no deals, setup done): Docky's brief shows one calm "nothing waiting" line, never an empty card. → Task 6, `dockyBrief` test.

---

### Task 1: Docky foundation (token, component, design rules)

**Files:**
- Modify: `apps/web/src/app/globals.css` (light `:root`, dark media block, dark class block, `@theme` colour mapping)
- Create: `apps/web/src/components/docky.tsx`
- Modify: `DESIGN.md` (§1.6 rewritten; new §3.1 "Docky"; token row)
- Test: `apps/web/test/docky.test.ts`

**Interfaces:**
- Produces: `type DockyMood = "neutral" | "listening" | "happy" | "alert" | "thinking" | "relaxed" | "unplugged" | "pointing"`; `Docky({ mood = "neutral", size = 40, className, decorative = true }: {...}): JSX` (an `img` with `alt="Docky"` when not decorative); `DockyNote({ title?: ReactNode, mood?: DockyMood, children, action?: ReactNode, onDismiss?: () => void, tone?: "neutral" | "alert", className }): JSX` (header "Docky · Only you can see this"); `DOCKY_ART: Partial<Record<DockyMood, string>>` (empty for now); `dockyArt(mood: DockyMood): string | null` (the mood's art, else `neutral`'s, else null → SVG).
- Tokens: light `--dd-docky #F2661F`, `--dd-docky-ink #A3410B`, `--dd-docky-tint #FFF1E8`; dark `--dd-docky #FF8A4C`, `--dd-docky-ink #FFA370`, `--dd-docky-tint #2B1A10`; Tailwind `--color-docky`, `--color-docky-ink`, `--color-docky-tint`.

- [ ] **Step 1: Write the failing test** — `docky.test.ts`: `dockyArt("alert")` returns null when `DOCKY_ART` is empty; with `DOCKY_ART.neutral = "/docky/neutral.webp"` set, `dockyArt("alert")` returns `"/docky/neutral.webp"` and `dockyArt("neutral")` the same; contrast check: `contrastRatio("#A3410B", "#FFFFFF") >= 4.5`, `contrastRatio("#A3410B", "#FFF1E8") >= 4.5`, `contrastRatio("#FFA370", "#141417") >= 4.5`, `contrastRatio("#FFA370", "#2B1A10") >= 4.5` (a small `contrastRatio` helper in the test, WCAG relative luminance).
- [ ] **Step 2: Run** `npx vitest run test/docky.test.ts` in `apps/web` → FAIL (module missing).
- [ ] **Step 3: Implement** tokens and `docky.tsx`. The SVG stand-in: rounded orange body (`fill: var(--dd-docky)`), pale face plate, two eyes whose shape follows the mood (closed arcs for happy/relaxed, wide for alert, one raised brow for thinking, headphone arcs for listening, a loose cable for unplugged). `DockyNote` is a `surface` card with a `docky-tint` header strip; `tone="alert"` uses `danger` text for the title only.
- [ ] **Step 4: Run** the test → PASS. `npm run typecheck -w @dealdock/web` → no errors.
- [ ] **Step 5: DESIGN.md** — replace §1.6 with: "Docky is the one voice of the product. He speaks only to the creator, in fixed places, and never in their messages: drafts stay 'In your voice'. No sparkles or AI chips." Add the token row and a §3.1 listing moods, slots and the rules from Global Constraints.

### Task 2: Gmail without Instagram (db + api)

**Files:**
- Modify: `packages/db/src/repos/ig-accounts.ts` (`resolveInboxOwner`, `connectEmailAccount`, `connectGraphAccount`)
- Modify: `packages/db/src/repos/voice.ts` (`resolveVoiceAccount`)
- Modify: `packages/db/src/repos/orgs.ts` (`getOnboardingProfile`: add `platform`, `ownerAccountId`; order creators first)
- Modify: `packages/db/src/repos/metrics.ts` (`markLeakScanStarted(orgId, igAccountId, since?: Date)`)
- Modify: `apps/api/src/routes/email.ts` (state carries an empty owner), `apps/api/src/routes/onboarding.ts` (leak scan on an email account)
- Test: `packages/db/test/safety.integration.test.ts`, `apps/api/test/onboarding-routes.test.ts`

**Interfaces:**
- Produces: `resolveInboxOwner(orgId, igAccountId?): Promise<{ id: string; handle: string } | null>` — null only when the workspace is not Roster and has no Instagram account; `connectEmailAccount(orgId, { ownerAccountId: string | null, ... })` — null allowed only when the org has no Instagram account and no other live ownerless inbox (`email_account_limit` otherwise); `resolveVoiceAccount` default order: active creator account → any creator account → ownerless email inbox; `connectGraphAccount` sets `ownerAccountId` on the org's ownerless email inboxes when it creates the org's first Instagram account (not on Roster with other creators).
- Onboarding profile `igAccounts[]` gains `platform: "instagram" | "email"` and `ownerAccountId: string | null`, ordered instagram creators first, then ownerless inboxes, then owned inboxes.
- `POST /onboarding/leak-scan` on an email account: `markLeakScanStarted(orgId, id, account.connectedAt)`, `scheduleEmailSync(orgId, id, "leak-scan:<epoch>")`, then `scheduleLeakScan` (which marks it complete, as today).

- [ ] **Step 1: Failing tests** (db integration): `connects Gmail with no Instagram account as the creator's own inbox` — org from `bootstrapOrganization`-style fixture without an Instagram account (create the org, then `prisma.igAccount.deleteMany` of its Instagram row), `connectEmailAccount(orgId, { ownerAccountId: null, ... })` → `ownerAccountId === null`; `resolveVoiceAccount(orgId)` → the inbox; a second ownerless inbox → `email_account_limit`. `adopts an ownerless Gmail inbox when Instagram connects` — then `connectGraphAccount(...)` → inbox `ownerAccountId === newIg.id`; `resolveVoiceAccount(orgId)` → the Instagram account.
- [ ] **Step 2: Failing api tests** (`onboarding-routes.test.ts`): `/email/connect` with `resolveInboxOwner` mocked to null → 200 with an authorize URL, and the callback calls `connectEmailAccount` with `ownerAccountId: null`; Roster without Instagram still 400 `ig_account_required` (mock throws).
- [ ] **Step 3: Run** `npm test -w @dealdock/api` (FAIL) and the db integration file with `RUN_DB_INTEGRATION=1 TEST_DATABASE_URL=…/dealdock_test` (FAIL).
- [ ] **Step 4: Implement** the repo and route changes. The OAuth state keeps its shape: owner `""` means none; `verifyState` maps `""` back to null.
- [ ] **Step 5: Run** both suites → PASS; `npm run typecheck`.

### Task 3: Leak Scan breakdown by label

**Files:**
- Modify: `packages/core/src/api-types.ts` (`LeakScanSummary.byLabel`)
- Modify: `packages/db/src/repos/metrics.ts` (`leakScanTotals`)
- Modify: `apps/web/src/lib/demo-store.ts` (`getLeakScan`), `apps/web/src/lib/api-store.ts` (default `byLabel: []` for an older API)
- Test: `packages/db/test/safety.integration.test.ts` (extend the existing leak-scan case), `apps/web/test/demo.test.ts`

**Interfaces:**
- Produces: `LeakScanSummary.byLabel: Array<{ label: ClassificationLabel; count: number; totalMinMinor: number }>`, high-intent labels only, biggest total first, same one-opportunity-per-thread rule as `totalMinMinor` (so the parts add up to the total).

- [ ] **Step 1: Failing tests** — db: in `counts one leak-scan opportunity per unanswered thread…`, `byLabel` sums equal `totalMinMinor` and `count`s sum to `commerceCount`; demo: a finished demo scan's `byLabel` totals equal its `totalMinMinor`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** — reuse the `opportunity` CTE with a `GROUP BY "label"`.
- [ ] **Step 4: Run** → PASS.

### Task 4: Onboarding — welcome with region, one Connect step for Instagram and Gmail, Docky

**Files:**
- Modify: `apps/web/src/lib/onboarding-flow.ts`
- Modify: `apps/web/src/app/onboarding/page.tsx`
- Modify: `apps/web/src/lib/demo-store.ts` (`connectEmail` without a creator account; onboarding profile `platform`/`ownerAccountId`), `apps/web/src/lib/types.ts` / store types as needed
- Modify: `docs/redesign/2026-12-12-docky-and-ux-plan.md` §5 (final order, below)
- Test: `apps/web/test/onboarding-flow.test.ts`, `tests/e2e/demo-ux.spec.ts`

**Final order** (welcome takes region; business stays before the scan because value estimates read the creator's prices, and re-estimating after the scan would mean classifying everything again):

`welcome (region line + Get started)` → `connect (Instagram card + Gmail card)` → `business` → `voice` → `scan` → `reveal`. "Connect later" → `business` → `done`.

**Interfaces:**
- `Step` drops `"region"` and `"email"` as walking steps; `stepFromQuery("region")` → `"welcome"`, `stepFromQuery("email")` → `"connect"` (old links and Google's return).
- `FlowContext = { connected: boolean; gmail: boolean }` (`connected`: at least one account, or one on its way back from OAuth); `flowSteps({ connected: false })` → `["welcome","connect","business","done"]`; `flowSteps({ connected: true })` → `["welcome","connect","business","voice","scan","reveal"]`; progress labels `Connect, Business, Voice, Scan`.
- Welcome: one line "Paid in ₹ · Asia/Kolkata · Change" (Change opens the currency/time-zone pickers inline); Get started calls `bootstrapWorkspace` then goes to connect. Docky `pointing` beside the heading.
- Connect: two stacked cards. Instagram card: as today's step (assurances, pilot invite help, personal-account help). Gmail card (only when `gmail`): "Brand emails, next to your DMs", Connect Gmail (`connectEmail(undefined, "onboarding")` when no Instagram yet, the Instagram id otherwise), the unverified-app hint. Each card shows its connected state. Continue enabled once either is connected; "Connect later" stays.
- Voice: consent for `igAccounts[0]` of the ordered profile (Task 2), which is the Gmail inbox for a Gmail-only creator; copy says "your sent replies" (not "DMs").
- Scan: Docky `listening` above the title; copy "Listening to your last 30 days…" and names the sources connected ("Instagram and Gmail"). Reveal: Docky `happy`, then the `byLabel` breakdown (label dot, count, low-end total) above "Conversations worth a look".

- [ ] **Step 1: Failing tests** — `onboarding-flow.test.ts`: the two `flowSteps` paths above; `progressSteps({connected:true,gmail:true})` labels `["Connect","Business","Voice","Scan"]`; `stepFromQuery("email", false)` → `"connect"`; `stepFromQuery("region", false)` → `"welcome"`; `nextStep("connect", {connected:false,gmail:true})` → `"business"`.
- [ ] **Step 2: Run** `npx vitest run test/onboarding-flow.test.ts` → FAIL.
- [ ] **Step 3: Implement** flow, page and demo store.
- [ ] **Step 4: Run** unit tests → PASS; update `demo-ux.spec.ts` onboarding assertions (no "Where do you get paid?" step; Connect shows both cards in demo; Gmail-only path reaches the scan) and run the demo spec against the running demo server.
- [ ] **Step 5: Update** plan doc §5 with the final order and why.

### Task 5: Docky's deal brief in conversations

**Files:**
- Create: `apps/web/src/lib/deal-brief.ts`, `apps/web/src/components/deal-brief.tsx`
- Modify: `apps/web/src/components/conversation.tsx` (render above the draft; drop the standalone "Looks like a brand deal" line it replaces)
- Test: `apps/web/test/deal-brief.test.ts`

**Interfaces:**
- Produces: `dealBrief(thread: DemoThread, now: number): DealBrief | null` with `DealBrief = { label: ClassificationLabel; estimate: { minMinor: number | null; maxMinor: number | null } | null; windowText: string | null; windowUrgent: boolean; asks: string[]; missing: string[]; scam: string | null }`. Null for non-money labels without a scam reason, and for closed conversations. `asks` from the newest open deal's terms (deliverables, usage) when one exists; `missing` from `thread.draft?.context?.missingFacts`; window text from `replyWindowInfo` (email: null).
- `DealBrief` component: `DockyNote` with estimate ("Could be worth ₹1.2L–2.5L", estimate wording, never emerald), window line (danger only when urgent), "Asks for" chips, "Your reply asks" for missing facts. Scam → `tone="alert"`, Docky `alert`, the reason, and no estimate.

- [ ] **Step 1: Failing tests** — brand deal with estimate and 2 h window → estimate set, `windowUrgent` true; fan/spam label → null; scam reason → `scam` set and `estimate` null; email channel → `windowText` null; closed thread → null; missing facts copied from draft context.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; check a brand thread, a scam thread and an email thread in the demo.

### Task 6: Today — Docky's brief, setup checklist, fewer groups

**Files:**
- Create: `apps/web/src/lib/docky-brief.ts`, `apps/web/src/lib/setup-checklist.ts`, `apps/web/src/components/docky-brief.tsx`
- Modify: `apps/web/src/app/page.tsx`, `apps/web/src/app/ledger/page.tsx` (takes "This week" and the coaching stages)
- Test: `apps/web/test/docky-brief.test.ts`, `apps/web/test/setup-checklist.test.ts`

**Interfaces:**
- `dockyBrief(input: { recommendation: ReturnType<typeof nextReply>; overdue: DealDto[]; toCheck: number; reconnect: string[]; now: number }): BriefItem[]` — at most 3, order: reconnect, reply (closing soon or biggest), most overdue deal, things to check. `BriefItem = { id: string; text: string; href: string; tone: "neutral" | "alert" }`. Empty input → one item `{ id: "calm", text: "Nothing waiting. I'll tell you when something could pay.", href: "/inbox" }`.
- `setupChecklist(input: { instagram: boolean; gmailAvailable: boolean; gmail: boolean; offers: number; pushOn: boolean; sent: boolean; sold: boolean }): Array<{ id: string; label: string; href: string; done: boolean }>`; Today shows it under the brief until all are done or the creator hides it (UI preference `dealdock.setupHidden`, not data). Gmail row only when available.
- Today keeps: brief (top, full width), money hero, Needs you (5), one "Deals" group (deals in progress + looks closed, 5 rows), follow-ups (3), comments row. Moves to Revenue: This week, coaching stages, sparkline. Pitch again and Rights and results stay but under Deals.

- [ ] **Step 1: Failing tests** for both pure functions (limits, order, calm item, Gmail row hidden when unavailable).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; check Today on desktop and phone in the demo.

### Task 7: Docky in empty states, warnings, Check these and errors

**Files:**
- Modify: `apps/web/src/components/ui/feedback.tsx` (`EmptyState` and `ErrorState` take `docky?: DockyMood`)
- Modify: `apps/web/src/components/kit.tsx` (`ScamWarning` uses Docky `alert`)
- Modify: `apps/web/src/app/review/page.tsx` (Docky `thinking` + "I'm not sure about these. Your answer teaches me."), inbox empty views, `apps/web/src/app/not-found.tsx`, `apps/web/src/app/error.tsx`, the reconnect banner on Today
- Test: the demo spec covers inbox zero and Check these copy

- [ ] **Step 1:** Add the prop and use it: inbox empty `relaxed`, nothing connected `unplugged`, review `thinking`, errors/404 `unplugged`, scam `alert`.
- [ ] **Step 2:** Demo spec assertions for the new copy; run the demo spec → PASS.

### Task 8: Checks

- [ ] `npm run typecheck`, `npm run lint`, `npm test` → all pass.
- [ ] Db integration file with the local Postgres (`RUN_DB_INTEGRATION=1`, `TEST_DATABASE_URL=…/dealdock_test`) → pass.
- [ ] Demo Playwright specs (`playwright.demo.config.ts`) against the demo server → pass.
- [ ] Walk the demo in light and dark, desktop and phone: onboarding both paths, Today, a brand/scam/email conversation, Check these, inbox zero.
