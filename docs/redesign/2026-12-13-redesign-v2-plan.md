# DealDock app, redesign v2: combined plan

13 December 2026. Written for review before any code. It covers every point from the 13 Dec feedback, with what I found in the code, the marketing site (PR #17, `docky/rig-kit`), outside research and fresh screenshots (`D:\code\.tools\shots\v9`, dark desktop).

Still true: a SaaS look (no landing-page fonts or layout), nothing auto-sends, the web never imports `@dealdock/ai`, money in integer minor units, every big new feature behind a flag in `packages/core/src/feature-flags.ts`.

---

## 0. Why Docky looks serious

Docky's face is picked by code at each place he appears. The rig has 12 moods (happy, laughing, excited, curious, thinking, focused, love, surprised, wink, sad, sleepy, celebrating) plus the wave pose. Each screen passes one:

| Where | Rule today (file) |
|---|---|
| Today, top card | `briefMood()` in `components/docky-brief.tsx`: **focused** if any item is "reconnect", wink if nothing is waiting, else happy; thinking while loading |
| Docky's read in a conversation | `components/deal-brief.tsx`: focused if under 6h to reply, else thinking |
| Scam warning | focused |
| Inbox empty pane / list empty | happy / wink |
| Errors, 404 | sad / thinking |
| Onboarding | happy + wave, thinking (scan), excited (reveal) |

In the demo, @ira.wanders is signed out of Instagram. That makes "Replies are paused" the first brief item, so Docky switches to **focused**: level brows and a flat mouth. The face was meant for scams, and at 92px it reads as grumpy. There are three faults:
- The worst item sets the mood for the whole day.
- The mood never changes as you work through the list.
- "focused" is the only face for "something needs attention".

Section 8 fixes all three.

---

## 1. What is wrong today

| # | Your point | What I found |
|---|---|---|
| 1 | Docky's read isn't informative | It shows only the label, the estimate, the reply window and "Looks like a brand deal". Classification stores one line of rationale and nothing structured about the ask. The site card shows a check list instead: what they asked (✓), what's missing (○ "your reply asks"), and red flags (✕). |
| 2 | Draft design | The draft is a chat bubble with a green outline, so it looks already sent. "In your voice" is green, the same as money. "Why this draft" is hidden in a ghost button, and the chips are vague. A huge white "Approve & send" pill dominates, and the sticky glass footer covers the thread. Nothing shows what Docky put in (a price, a link) or what it asks for. |
| 3 | Instagram vs email look alike | The only cue is a 13px envelope before an email's snippet. Instagram rows have no channel mark at all. |
| 4 | Deliverables tracking | The data model already has a lot: deliverables with due date, done, post link and results, plus usage, exclusivity, revisions, advance %, payment days and the disclosure checklist (`DealTerms`, `packages/core/src/api-types.ts:598`). The UI shows them only as "next deliverable" inside a conversation's deal card. There is no deals screen, no week view, no approval step, and the brief's requirements (hashtags, tags, talking points, codes) aren't captured. |
| 5 | Drafts should know the creator | Drafts already get offers with prices and add-ons, the rate-card link, a 500-character business summary, typical price ranges, voice rules, past replies, edit lessons and running exclusivities (`CreatorContext`, `packages/ai/src/types.ts:51`). Missing: niche, audience and stats, what you won't promote, default terms (usage included, advance, net days), minimum fee, turnaround, availability, FAQs, past brands. |
| 6 | Logo | The app draws its own green chat-bubble mark (`kit.tsx` `Logo`, `app/icon.svg`). The site uses the orange **D mark** (`public/brand/d-mark.svg`, 1.7KB vector, plus white and charcoal PNGs and app icons). |
| 7 | Shortcuts twice | Keyboard shortcuts appear in the workspace menu (`shell.tsx:304`) and again as the sidebar's bottom row (`shell.tsx:273`). |
| 8 | "In your creators' DMs" symbols | That's `ValueStrip`: one coloured pill per conversation, coloured by label, with no legend. It doesn't tell you anything. "lower estimate" is also confusing wording. |
| 9 | Sidebar top | The green logo, "DealDock" and "Demo" sit right above a second avatar, "DM Diya Mehra Studio", and the creator rows below use the same initials-in-a-circle avatars. Three similar marks are stacked within 100px. |
| 10 | Docky is static | Big instances only float, breathe and blink. He waves only in onboarding, nothing reacts to what you do, and the brief, the read and the drafting state never animate between states. |

Also seen in the v9 screenshots:
- Inbox at 1440px: the list is 380px wide and the rest of the window is empty until you pick a conversation.
- The creator filter chips are clipped ("@rohan.coo…").
- The conversation's right panel is two-thirds empty, while a full-width green "Record a deal" button shows even before anything is agreed.
- Emerald is overloaded: money, the primary success colour, "In your voice", the "Record a deal" button and the logo all share it.
- The "N" circle at the bottom left of the screenshots is Next.js's dev indicator, not part of the app.

---

## 2. Direction

- **Docky reads, the app is the desk.** Docky's words always sit in his card ("only you see this"). Screens stay calm, dense and SaaS.
- **Colour has one job each.** Orange is the brand: the D mark, Docky, focus and selection. Emerald is money only: estimates, recovered, paid. Channel colours appear only in the channel glyphs. Danger, waiting and review stay as they are.
- **Every number says "so what".** A tile or chip has a label, a value and the next step, never just a value.
- **One deal, one place.** A deal opens in Deals with its checklist. A conversation and Today link into it; they don't each re-render it differently.

---

## 3. Brand and shell (UI only, S)

**Logo:**
- Copy the site's `d-mark.svg` (vector) and the white and charcoal marks into `apps/web/public/brand/`.
- `Logo` renders the D mark: orange on light, and orange on dark too, since it has contrast on `--dd-canvas` dark.
- Regenerate `app/icon.svg`, `apple-icon.png` and the PWA icons from the site's `build-brand-icons.mjs` recipe: a white D on the orange tile.
- One mark everywhere: sidebar, sign-in, onboarding, error pages, the public rate card and the invoice PDF header.

**Sidebar, restructured** so only one mark sits at the top and you sit at the bottom (the Linear / Slack pattern):

```
┌──────────────────────────┐
│ [D] DealDock      Demo   │  ← product mark only
│ ⌕ Search          Ctrl K │
│                          │
│ ⌂ Today                  │
│ ✉ Inbox              21  │
│ ◫ Deals               3  │  ← new (section 6)
│ ↗ Revenue                │
│                          │
│ STUDIO                   │
│ ☺ About you              │  ← new (section 7)
│ ◇ Offers & rates         │
│ ≋ Your voice             │
│                          │
│ CREATORS (Roster)        │
│ ◎ All creators           │
│ (ig) @diya.moves     11  │  ← real profile photos when we have them
│ (ig) @rohan.cooks     3  │
│ (ig) @ira.wanders    !   │  ← "!" = reconnect
│                          │
│ ⚙ Settings               │
│ ┌──────────────────────┐ │
│ │(DM) Diya Mehra Studio│ │  ← account menu: theme, keyboard
│ │     Roster plan    ⌃ │ │    shortcuts (?), help, sign out
│ └──────────────────────┘ │
└──────────────────────────┘
```

- The bottom "Shortcuts" row is **removed**. Shortcuts stay in the account menu, on the `?` key and in ⌘K.
- On the icon rail (md) the D mark is at the top, the account avatar at the bottom, and the nav in between.
- Phone tab bar: Today · Inbox · Deals · Revenue · You. That's 5 tabs, still within thumb reach.

---

## 4. Inbox (UI only, M)

**Channel identity.** Instagram gets the official glyph, as on the site (`app-logos.tsx`). Email gets a mail icon in a neutral tile, not the Gmail logo (D2).
- A **channel badge** sits on the bottom-right of every avatar (18px). The verified tick moves next to the name, where Instagram shows it.
- Email rows read like email: the sender, then the **subject in bold**, then the snippet. DM rows read like chat: the sender, then the message.
- The thread header shows the glyph and the words "Instagram DM · replying as @diya.moves" or "Gmail · diya@…".
- New channel filter beside the views: All · Instagram · Gmail.

> Brand rules (decision D2):
> - Meta lets apps use the Instagram glyph to point to Instagram, using official files only, not implying endorsement, with a **29px minimum**.
> - Google says its logos need a partnership or written approval; the Marketplace guidance is the words "for Gmail™" and not using the logo as yours. The site already shows both.
>
> My recommendation: the glyph at ≥29px where it stands alone (thread header, Settings, onboarding), and file Google's brand request now. Until approval, show the Gmail logo only in Connections, and in rows use the word "Gmail" plus a neutral envelope.

**Row v2.** It keeps the 3-line rhythm, but every line has one job:

```
(avatar+badge) Monsoon Athletica ✓                     2h left ●
               Hey Diya, we're putting together a 3-month…
               [Brand deal] [₹1.2L–2.5L] [Draft ready]  (DM) @diya.moves
```

- Line 1: name, verified tick, and on the right the urgency: the time left, or the age.
- Line 2: subject for email, preview for DMs.
- Line 3: chips. Label, money (an emerald pill), state (Draft ready / Looks closed / Follow-up due / **Reel due Fri** once a deal is running), and the creator last (Roster only).
- The orange-red ring on the avatar becomes a 3px left accent bar on urgent rows. It's quieter, and it doesn't fight the channel badge.

**Layout:**
- Desktop ≥1024px auto-opens the top conversation, like mail apps do. The empty "Pick a conversation" pane shows only when the list is empty.
- Creator chips become an "All creators ▾" menu next to search, so nothing clips.
- The list widens to 400/460px at xl/2xl.

---

## 5. Docky's read, generated from the message (API + worker + UI, L, flag `dealRead`)

**What he reads.** These are the fields that matter for a brand deal, from contract guides (Toptal, SAG-AFTRA, Later, Sprout, Influencer Marketing Hub):
- deliverables (format × count × platform)
- timeline (draft due and go-live dates)
- approval rounds and revisions
- usage rights: organic or paid, where, for how long
- partnership ads (whitelisting)
- exclusivity: category and length
- budget, payment terms (advance, net days) and how payment is made
- product or gifting only
- disclosure

Creators push back most on usage length, exclusivity scope and payment terms. Coaching and course leads need a different list: which offer, the start date, whether they're ready to pay, and their objections.

**Shape.** One structured read per money conversation, refreshed when a new inbound message arrives. A `DealRead` stored with the classification:

```ts
type Check = { text: string; state: "ok" | "miss" | "bad"; note?: string };
interface DealRead {
  summary: string;                // "3-month ambassador program for their winter running line"
  asks: Check[];                  // ✓ what they asked for, as they said it
  missing: Check[];               // ○ what a quote needs and they didn't say → the draft asks
  flags: Check[];                 // ✕ scams, perpetual usage, unpaid "collab", exclusivity clash, payment asks
  terms: Partial<DealTerms> & { budgetMinor: number | null; giftingOnly: boolean };
  dates: Array<{ label: string; at: string | null; text: string }>; // "Launch · January", "Call · this week"
  messageId: string; modelVersion: string; generatedAt: string;
}
```

- **The model only extracts.** Everything with a number or a rule is computed in core, without the model:
  - **Your price** comes from the rate card or offers and their add-ons: "1 Reel + 3 Stories, 30 days organic = ₹1.6L from your rate card".
  - **Exclusivity clash** checks your running deals: "You agreed no other skincare with Kesar & Clay until 20 Jan".
  - The **reply window**.
- If the message doesn't say something, it goes in `missing`. It is never guessed.
- Where it runs:
  - It folds into the classification call for money labels in the worker, so there's no extra call.
  - The API serves it on thread detail.
  - The web only renders it.
  - Scams keep their existing warning and never show money.

**Card.** On wide desks it's the right panel. On phones and narrower desks it's inline under the sender intro, folded to two lines. The example uses the demo's Monsoon Athletica message; the rate and exclusivity lines are made up.

```
(Docky curious) Docky's read · only you see this
Paid brand deal · could be worth ₹1.2L–₹2.5L
Your rate card: ₹1.6L for 1 Reel + 3 Stories            [Use in reply]

What they want
 ✓ 3-month ambassador program
 ✓ Monthly retainer + performance bonus
 ✓ A call this week
Missing (your reply asks)
 ○ Deliverables per month
 ○ Usage rights and length
 ○ Budget
Watch out
 ✕ Ambassador deals usually mean exclusivity: you have
   Kesar & Clay (skincare) until 20 Jan. Not the same category.
 ✕ Ask how the performance bonus is measured
Dates  Reply · 2h left · Their launch · January
```

- Docky's mood follows the read: excited for a strong fit, curious when things are missing, concerned for flags, focused for a scam.
- "Use in reply" puts the quoted price into the draft.
- "Record a deal" pre-fills from `terms`, so "1 Reel + 3 Stories" becomes 4 deliverables.

---

## 6. Deals and deliverables (data + API + UI, L, flag `dealsWorkspace`)

**Data.** This extends what exists, with no new tables for the basics, and `normalizeDealTerms` keeps old deals readable:
- `DealDeliverable`:
  - add `format` (reel · story · post · carousel · video · short · live · ugc · other), `platform`, `count`
  - add `status` (to do → drafting → sent for approval → approved → posted → results sent); `done` stays, derived from status ≥ posted
  - add `draftDueAt`, `goLiveAt` and `revisionsUsed`
- `DealTerms.brief`: `mustInclude[]` (talking points), `hashtags[]`, `mentions[]`, `links[]`, `promoCode`, `avoid[]`, plus `productShipped` and `productReceived` for gifting.
- The deal stage gains **in production** between agreed and invoiced. It's derived from deliverable status, so no migration is needed for existing rows.

**Screens:**
- **Deals** (`/deals`, new nav item):
  - A "This week" strip: every deliverable due in the next 7 days with a one-tap status.
  - Below it, deals grouped by what's next: *To make · Waiting on brand approval · To post · To invoice · Waiting for payment · Done*.
  - Each card shows the brand, creator (Roster), fee, "2 of 4 delivered", the next item and date, and the payment state.
- **Deal page** (`/deals/[id]`, replacing the sheet for in-app deals):
  - Terms at a glance.
  - A **deliverables checklist**, each with status and dates, the post link and results.
  - The **brief checklist** to tick before posting: hashtags, @mentions, link or code, the disclosure label (the existing ASCI items).
  - Usage and exclusivity end dates (the existing reminders), the money (invoices and payments), and a link to the conversation.
- **Today:** a "Due this week" group. Deliverables replace the money-only "Deals in progress", which stays on Revenue.
- **Inbox row:** a deal chip, "Reel due Fri" or "2/4 delivered".
- **Conversation:** once a deal is agreed, the right panel switches from Docky's read to the deal checklist.
- **Reminders:** a push notification the day before a draft or go-live date. It never sends anything to the brand.

Docky's part: when a brand writes "please share the draft by Thursday", the read proposes "Set draft due · Thu 18 Dec" on the deal, and you confirm.

---

## 7. "About you": what drafts know (API + worker + UI, M, flag `creatorKnowledge`)

A Studio page, per creator on Roster with the workspace answers as defaults (the pattern `business-profile.ts` already uses):

| Section | Fields | Used for |
|---|---|---|
| You | niche, city, languages, one-line bio, links (media kit, portfolio) | tone and facts in replies |
| Audience | followers and avg views per platform (from Instagram insights where we have them), top cities, age and gender split, engagement | "Can you share your stats?" replies |
| Rates | already in Offers & rates: per-format prices and add-ons (usage, partnership ads, exclusivity, revisions, rush, raw footage) | quotes; never invented |
| Defaults | minimum fee, usage included, revisions included, advance %, payment days, turnaround, barter yes/no | terms in replies, recap and invoices |
| Won't do | categories and brands you decline (alcohol, betting, crypto…) | polite-decline drafts and a flag in the read |
| Calendar | busy dates, travel | "When can you go live?" |
| FAQs | your answers to repeat questions | retrieved per message |
| Past brands | filled automatically from paid deals | social proof in pitches |

- **In drafts:** a `knowledge` block in `CreatorContext`, with FAQs retrieved per message like exemplars.
- **"Why this draft"** lists the facts used ("Your Reel rate ₹40K · 30 days organic included · no barter").
- **Missing facts become a one-tap question.** "Docky doesn't know your rate for a 3-month ambassador program" → [Add it] opens a small form. The answer is saved once and used from then on, so the existing `missingFacts` stops being a dead end.
- Onboarding asks for only 3 of these. The rest fills in over time from these prompts.

---

## 8. Docky: moods and motion (UI only, M; new art optional)

**Mood rules, rewritten** as one function per place, unit-tested:
- **Today:** happy by default. Excited when big money is waiting. **Concerned** (new face: soft raised brows, small mouth) when something is broken, and he *looks toward* that row instead of frowning. Wink when all clear, celebrating right after you record or get paid, sleepy late at night with nothing waiting.
- **Read:** as in section 5.
- **Drafting:** thinking dots while a draft is written.
- **Sent:** laughing for 1.5s.
- **Errors:** sad.
- **focused** stays for scams only.

**Motion moments.** At most one at a time, nothing loops for attention, and every one is added to the reduced-motion list:

| Moment | Motion |
|---|---|
| First visit of the day | waves once, then settles and looks at the brief |
| You finish a brief item | a small hop; the row checks off and the list closes up |
| The read is generating | thinking dots, then pops into the result mood |
| Draft being written | his head in the composer with dots, replacing "Writing it in your voice…" |
| Deal recorded or paid | celebrating with confetti, once |
| Pointer on Today's card | head follows subtly (desk only), as on the site |
| Mood change | the face cross-fades instead of snapping |

**New art (optional):** the rig README's pose pipeline (`prompts.json` → `build.py`) can add **pointing** (for "start here") and **thumbs up** (success) poses. Each body is about 35KB, and nothing is redrawn in code.

---

## 9. The draft composer (UI, M; uses sections 5 and 7 when on)

```
┌ Draft reply · to @monsoonathletica on (ig) Instagram   Not sent ┐
│ Sounds like you · 92%                   Option 1 2 3   ↻   ⋯     │
│ ─────────────────────────────────────────────────────────────── │
│ Heyy! Thank you for thinking of me 🙏 This sounds like a lovely  │
│ fit. Could you share the brief: ‹deliverables, timeline and      │
│ usage›? Then I'll send ‹my rate card›. – D                       │
│ ─────────────────────────────────────────────────────────────── │
│ Docky put in: ✓ asks for deliverables, timeline, usage           │
│               ✓ rate card link   ○ no ambassador rate yet [Add]  │
│ [Shorter] [Warmer] [More formal] [Hinglish]  Tell Docky…  ⏎      │
│ ─────────────────────────────────────────────────────────────── │
│ Nothing sends without you · Reply window 2h left   [Copy] [Send ⌃⏎] │
└──────────────────────────────────────────────────────────────────┘
```

- An **editor on a neutral surface**, not a chat bubble, so it can't be mistaken for a sent message. It's still clearly yours: "Not sent", and provenance in orange or neutral rather than money-green.
- **Inline facts** (‹…›) are subtly underlined. Hovering one says where it came from ("From your rate card").
- **"Docky put in"**: what the draft did and what it couldn't (from the read and `missingFacts`), with the fix one tap away.
- **Steering:** four clear chips plus a free-text instruction. The API already takes `instruction` (≤200 chars).
- **Send** is a normal primary button with its shortcut. Phones keep slide-to-send.
- While you scroll up through the conversation, the composer **collapses** to one line ("Draft ready · 42 words · Review"), so it never covers the thread.

---

## 10. Today (UI, M; deliverables part needs section 6)

- **Brief card:** keep three items. The new mood rules, items checking off with motion, and a fourth "Due this week" item when a deliverable is due within 48h.
- **Metric tiles** that explain themselves:
  - **In your DMs:** "₹7.4L+ waiting · 16 conversations". A **labelled** breakdown replaces the unexplained pills: Brand deals ₹5.2L · 9 · Coaching ₹1.4L · 4 · Other ₹0.8L · 3, as a stacked bar with a legend. Then "3 close today · 4 drafts ready" → Review drafts.
  - **Recovered this month:** keep the ring. Add "₹X to go" and the best day.
  - **Owed:** the total, plus who is late and by how many days, with Remind.
- **Main column:** Needs your reply (top 5, "Review draft" on rows that have one) → **Due this week** (deliverables) → Looks agreed, record it → Follow-ups → Rights and results → Pitch again. "Deals in progress", which is money, moves to Revenue.
- **Side:** setup (until done), Check these, Comment leads.

---

## 11. Phases

| Phase | Contents | Backend | Flag |
|---|---|---|---|
| 1 | Sections 3, 4 and 8 (mood rules and motion), plus 9 and 10 without new data | none | none: restyle of existing surfaces |
| 2 | Section 5, Docky's read | worker extraction, core pricing and clash checks, API field | `dealRead` (off by default) |
| 3 | Section 6, Deals and deliverables | `DealTerms` / `DealDeliverable` extensions, `/deals` routes | `dealsWorkspace` |
| 4 | Section 7, About you, plus composer facts | business context schema, drafting context, Why this draft | `creatorKnowledge` |
| 5 | QA | screenshots of every screen (desk, phone, dark) and iteration; unit tests for each mood rule, read pricing, clash checks and deliverable status; demo e2e updates; DESIGN.md and pending.md (flag-removal rows) | — |

Each phase ends the same way:
- typecheck, the boundary lint and the unit tests pass
- the demo browser suite runs
- a screenshot review, iterated until each screen holds up

The integration and real-browser gates need Postgres, Redis and a browser. They get claimed only if they actually ran.

---

## 12. Decisions (agreed 13 Dec 2026)

- **D1. Brand colour.** The orange D mark and Docky are the brand: logo, Docky, selection and focus. Emerald is for money only.
- **D2. Channel marks.** The official Instagram glyph for Instagram. Email gets a mail icon, not the Gmail logo, which needs Google's written approval. The words "Gmail" and "for Gmail" stay in text.
- **D3. Deals** is its own tab.
- **D4. "About you"** starts as a form plus FAQs, with media-kit import later. After onboarding, filling it in is an **optional item in the setup checklist** on Today.
- **D5.** The read is folded into classification for money messages, so there's no extra model call.
- **D6. Order:** Phase 1 first, then 2, 3 and 4.

Sources:
- [Toptal: influencer contracts](https://www.toptal.com/creator/post/influencer-contracts)
- [SAG-AFTRA: top 10 things in an influencer agreement](https://sagaftra.org/sites/default/files/2025-04/Top%2010%20Things%20to%20Include%20in%20Your%20Influencer%20Agreement_0.pdf)
- [Later: influencer contracts](https://later.com/blog/influencer-contracts/)
- [Sprout Social: influencer contract template](https://sproutsocial.com/insights/influencer-contract-template/)
- [Influencer Marketing Hub: licensing risk checklist](https://influencermarketinghub.com/legal-risk-assessment-checklist-for-influencer-licensing-deals/)
- [Taskade brand partnership tracker (draft and live dates)](https://www.taskade.com/app/brand-partnership-tracker-2bdgy69f2aqq467w)
- [Meta: Instagram brand resources](https://about.meta.com/brand/resources/instagram/instagram-brand/)
- [Google brand elements](https://about.google/brand-resource-center/brand-elements)
- [Google Workspace Marketplace branding](https://developers.google.com/workspace/marketplace/terms/branding)
