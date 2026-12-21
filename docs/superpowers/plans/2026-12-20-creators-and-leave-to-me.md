# Creators and Leave to me: build plan

**Status:** built on 20 December, all four phases, behind flags that are off by default. What differs from the mockups and what waits is in section 10 of the Creators audit.

**Goal:** build the Creators pages (A's desk as the main page, the Cover page for each creator with the manager's tools, Your page for Solo and Studio) and Leave to me in Studio.

**Spec:** `docs/redesign/2026-12-20-creators-audit.md` (sections 5 and 9) and its mockups: `r2-main.png`, `r2-page-1-cover.png`, `r2-plans.png`, `a-desk-manager-tools.png`. Leave to me: `docs/redesign/2026-12-19-studio-audit.md` section 9.

**How it's built:** pure rules in `@dealdock/core` with tests, org-scoped repos and routes in the API, one `creators` slice in both web stores, screens in `apps/web/src/components/creators/`. Built inline, one phase after another, with checks after each.

## Rules that hold throughout

- Nothing auto-sends. Messages for a creator are copied or opened in WhatsApp by a person. A shortlist link goes into a draft that a person approves.
- The worker imports nothing new from messaging. The web imports neither `@dealdock/ai` nor `@dealdock/messaging`.
- Money is integer minor units. Tenant checks never sit behind a flag.
- Green is money that arrived; ₹0 is ink; late is amber; red is only for destructive actions.
- One filled button per card. Every label says what it does.
- With a flag off, the API answers `404 feature_disabled` and the screen shows no trace of it.

## Decisions

| | Decided |
|---|---|
| Creator's page | Cover |
| Your page | Solo and Studio get it. `/roster` opens it on those plans |
| Looked after by | A label. It changes no permission. Cover while away is a second person with two dates, and ends by itself |
| The public link | Today's rate card link with three new parts: posts, free dates, brands. Each starts off. Amounts never show |
| Posts | Live posts recorded on deals (their public links). Instagram pictures aren't stored, so a tile shows the format on a colour, and a creator with no live posts gets a plain tint |
| Reconnect | The owner sees Reconnect. A manager gets a message to copy, because private links wait for a security review |
| Leave to me, when it applies | Only to a fresh reply draft. Not to follow-ups, recaps, reminders or comment replies. Typing what to say, or "Draft an answer anyway", skips it; the style chips (Shorter, Warmer) keep the holding line |
| Leave to me, who decides | Rules first, with no model call. The model may also name a topic the rules missed |

**Not built, on purpose:** private links to connect or answer (`creatorLinks`, security review), the cut and month statement (`creatorStatements`, accountant), and Studio's Workbench redesign (needs its own guide).

## Flags (all off by default)

| Flag | Env | Gates |
|---|---|---|
| `leaveToMe` | `FEATURE_LEAVE_TO_ME_ENABLED` | Studio's card, the settings route, the rule in drafting, the marks in Inbox and the conversation |
| `creatorPages` | `FEATURE_CREATOR_PAGES_ENABLED` | The main page, the creator's page, Your page, and their routes. Off keeps today's roster page |
| `brandPage` | `FEATURE_BRAND_PAGE_ENABLED` | The new parts of the public link, and the tab that edits them |
| `brandShortlist` | `FEATURE_BRAND_SHORTLIST_ENABLED` | The shortlist page, its routes and its public page |

Each goes in the registry, `.env.example`, the AGENTS.md list, `DEMO_PREVIEWS` and pending.md.

## Phase 1 · Leave to me

- **Core** `leave-to-me.ts`: topics `contract`, `payment_dispute`, `legal`, `health` (on) and `discount` (off). English and Hinglish patterns. Up to 5 of your own, each with words to look for. A holding line of 1 to 300 characters with a default. `leaveTopicOf(texts, settings)` and `LeaveToMeSchema`.
- **Core** `next-step.ts`: new step `answer_yourself`, after `check_label`, when an unanswered conversation's draft was left to the person.
- **AI**: `withLeaveToMe(pipeline)` wraps whatever `createPipeline` returns. The draft tool gains `leaveTopic` only when the creator has topics on. `DraftContextSummary.leftToYou?: { topic, label }`.
- **DB**: `IgAccount.leaveToMe Json?`; `getCreatorContext` returns it only with the flag on; `getLeaveToMe`, `saveLeaveToMe` with an audit row.
- **API**: `GET/PUT /leave-to-me`; `answerAnyway` on `POST /threads/:id/draft`.
- **Web**: a card on Your voice (a switch per topic, add your own, the holding line, try a message), a banner in the composer with "Draft an answer anyway", the Inbox row's words.
- **Tests**: every topic has messages that must match and messages that must not; the wrapper makes no model call on a rule match, and passes steered drafts through; both flag states on the route; the demo.

## Phase 2 · Creators data

- **Core** `creators.ts`:
  - `doNext`: disconnected, then the reply window closing soonest, then late money, then work due in 7 days, then nothing.
  - `askWindow`: "first week of January", "6–17 Jan", "by 1 January", "in December" become days; anything else is null.
  - `clashFor`: an ask clashes when its days overlap an exclusivity and they share a category word. No category word, no clash.
  - `freeFrom`: today if the next seven days have nothing going live and no busy day, otherwise the first Monday whose week is clear, never before a date passed in.
  - `creatorMessage` and `weeklyUpdate`, in English or Hinglish, with or without amounts.
- **DB** migration `202612200001_creators_and_leave_to_me`: on `IgAccount` `leaveToMe`, `brandPage`, `monthlyGoalMinor`, `lookedAfterBySeatId`, `coverSeatId`, `coverFrom`, `coverTo`; tables `CreatorNote` and `Shortlist`. Seats set to null when removed.
- **API**:
  - `GET /creators`: one row per creator with since, niche, numbers, goal, six months earned, looked after by, questions, asks, busy dates, brands worked with. Any seat reads it on a one-creator workspace; `view_roster` is needed on Roster.
  - `PUT /creators/:id`: goal, looked after by and cover. Owner or manager.
  - Notes: list, add (idempotent), delete your own (or any, as the owner). Never given to Docky.
  - `GET /creators/:id/activity`: the audit log for one creator, `export_data` as today.
- **Demo**: joining dates, niche and numbers for Rohan and Ira; a goal each; a price of their own; Kabir looks after Rohan; a note. A plan switch under Previews shows Solo and Studio.
- **Tests**: rules, routes in both flag states, tenant isolation in the integration suite.

## Phase 3 · Screens

- **Main page** `/roster`: the table with who needs you first, the totals row, Who's free for four weeks, Docky's card, Add a creator with the places left. Phone: one card per creator, names below.
- **Creator's page** `/roster/[id]` (the account id, because a handle can change): cover, face, Looked after by, Copy rate card link, Write an update. Tabs: Overview, Deals, Money, Brand page, Setup, Team.
- **Your page** on Solo and Studio: hero, the month in one line, what's on your page, brands, a live preview. Opened from the account menu and the phone's You tab. Studio adds Team.
- **Sheets**: the one message (questions first, then the week), looked after by and cover, the goal, add a creator.
- **Rail**: Creators from the first creator on Roster. Crumbs and the palette follow.
- **Tests**: view-model tests; a browser spec for desk, phone, plans and flags off.

## Phase 4 · What brands see, and checks

- **Brand page** (`brandPage`): the tab's three switches and pickers, the public page's new parts, a live preview.
- **Shortlist** (`brandShortlist`): `/shortlist` with picked creators, the date each is free, prices and numbers on or off; a link for 30 days that can be turned off; "Put the link in the reply"; the public page `/s/[token]`, which never says why someone isn't free.
- **Docs**: both audits, AGENTS.md, `.env.example`, pending.md, ARCHITECTURE.md where it lists public routes.
- **Checks**: types, boundaries, unit, integration with the new migration, browser suites on desktop and phone, and screenshots in light and dark at 1440, 1366 and 390 wide.

## Watch for

1. A creator with no deals, no posts and no profile: every card says so in one line, with no ₹0 in green and no empty chart.
2. A manager who can't change settings: no button that answers 403.
3. A handle with dots or capitals in the address, or one that isn't in this workspace: the right page, or "not in this workspace".
4. A message that only mentions a topic ("loved your contract tips"): it must still get a normal draft.
5. A cover that ended, or a seat that was removed: the label goes back to the first person, or to nobody.
