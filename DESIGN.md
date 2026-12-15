# DealDock — Design System v4: "Crisp workspace" (on v3, "Native money messaging")

14 December v4: the user found the v3 screens too soft for a SaaS desk ("I don't like the designs"), so the same palette, type, Docky and layout grammar now wear crisper shapes: cards at 14px with a visible hairline edge and a softer lift, wells and notes at 12px, controls at 8–10px; buttons and icon buttons are rounded rectangles (chips, toggles, avatars and dots stay round); secondary buttons and inputs are white with an outline instead of grey fills; money and primary buttons lose their glow; monograms are a soft tint of their hue instead of a saturated gradient; uppercase eyebrows became quiet context lines; every app page shares one 1200px container and left edge, with narrow pages (About you, Activity, the draft queue) left-aligned inside it; a deal page puts its money beside the work on large screens; Activity is one log with day bands. This reverses part of the 4 November restoration below on purpose. Evidence and the full list: [UI test and visual audit](docs/redesign/2026-12-14-ui-test-and-visual-audit.md).

Status: v3 shipped in `apps/web` on 31 Oct 2026. Replaces v2 (plum hero, highlighter, serif money), which was rejected along with three mockup rounds. The tokens live in `apps/web/src/app/globals.css`; the shared pieces live in `apps/web/src/components/kit.tsx` and `apps/web/src/components/ui/*`.

4 November restoration: a later polish pass had drifted from this system (a warm canvas, a green-tinted dark theme, heroes made plain or dark green, outlined cards, rounded-rectangle buttons, emerald navigation and a plain draft box). Those are back to the tokens and components below; that pass's fixes stay (wrapping titles, consent-off composer guidance, focus in Check these, creator-scoped links, estimate wording). Also new: underline view tabs that fit the desk pane (arrow keys move between them) and a peeking creator chip rail in place of scroll buttons; the Check view starts the one-at-a-time sort; the desk's empty pane opens the biggest conversation in scope; rows show the creator inline so their facts fit one line; desk panes fill the window under any banner; disclosures draw their own chevron; Activity is a compact log with right-aligned times.

1 November refinement: retain this visual language. Today now recommends an actionable closing-window reply before falling back to value, and surfaces reconnection. Shared queues and conversation headers retain creator identity. Detailed reply steering and manual style axes use disclosure. Review shows sorted/remaining progress and a finite skip-for-later flow with focus and Undo. Revenue and CSV share creator/month filters. Changed scopes hide old data immediately; mobile filters have 44px targets. See the [hands-on audit and test evidence](docs/ux-and-product-audit-2026-11-01.md).

## 1. What it should feel like

DealDock is a messaging app whose messages are worth money. It should feel like a premium native app on a phone (Messages, Wallet, a bank app) and like a calm, fast desk on a laptop. It must never feel like a generic CRM, a toy, or an AI chatbot.

Principles:

1. **Colour has one job each.** Orange is the brand: the D mark, Docky, selection, links, toggles, progress and the ready-draft cue (`brand` tokens). Emerald is money only: confirmed money and money actions, such as recording a deal once a conversation looks closed (`money` and `recovered` tokens). Nothing that isn't money is green, and focus rings stay blue (13 Dec 2026, docs/redesign/2026-12-13-redesign-v2-plan.md D1).
2. **The platform's grammar, worn crisply.** Large titles, grouped inset lists, bottom sheets, a glass tab bar, swipe-and-slide gestures, with the crisp corners and outlined controls of a work tool (v4). Users already know how these work.
3. **The person first.** Every conversation row leads with a face (tinted monogram or photo), the name, then the money. Labels are small dots with words, not badges.
4. **Calm by default, loud only when money is at risk.** The red ring and red copy appear only when a reply window closes within the hour or six hours. No unread dots, no confetti.
5. **Human approval is the brand.** Nothing sends on its own. The send gesture is deliberate (slide on touch, a primary "Approve & send" button with ⌘↵ on desktop), and every send gets an undo window.
6. **Docky is the one voice of the product.** He speaks only to the creator, in fixed places, and never inside their messages (§3.1). No sparkles or decorative AI chips. Drafts say "In your voice", with a waveform glyph. Historical edit rates are labelled as drafts sent with light edits, rather than a quality score for the current draft. Synthetic audio still needs its explicit disclosure.

## 2. Tokens

Components use the Tailwind classes generated from the tokens (`bg-canvas`, `text-ink-2`, `bg-brand`, …). No raw hex in components (the dark hero cards have their own tokens, below), and never `dark:` utilities: the tokens switch.

### 2.1 Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F5F5F7` | `#09090B` | App background |
| `surface` | `#FFFFFF` | `#141417` | Cards, grouped lists, bubbles in |
| `inset` | `#F1F1F4` | `#1F1F25` | Wells, segmented tracks, hover fills |
| `fill` | `#E6E6EB` | `#2A2A31` | Switch off, meters, progress tracks |
| `border` (`edge`) | `rgba(18,18,28,.13)` | `rgba(255,255,255,.13)` | Outlines of secondary buttons, inputs and the selects (v4) |
| `ink` / `text-1` | `#0B0B10` | `#F4F4F6` | Primary text, primary buttons, outgoing bubbles |
| `ink-2` | `#4A4A55` | `#ABABB6` | Secondary text |
| `ink-3` | `#64646D` | `#8C8C98` | Captions, metadata (AA on canvas) |
| `brand` / `brand-strong` / `brand-tint` / `on-brand` | `#B63D0A` / `#9A3412` / `#FFF1E8` / `#FFFFFF` | `#FF8A4C` / `#FFA370` / `#2B1A10` / `#1A0B03` | The D mark's orange: links, switches on, active nav, progress, selection, the slide fill, "Draft ready". Never money |
| `money` / `money-strong` / `money-tint` / `on-money` | `#077A51` / `#05673F` / `#E3F5EC` / `#FFFFFF` | `#2FD58E` / `#4BE3A1` / `#0E2A1F` / `#04130D` | Money only: money buttons (record a deal once it looks closed, mark paid), money pills and wells |
| `recovered` | `#06744D` | `#3BDD98` | Confirmed money text |
| `waiting` | `#955900` | `#FFB547` | Waiting, needs reconnecting |
| `review` | `#5B4FD6` | `#A79BFF` | "Check these", uncertain labels |
| `danger` | `#C8232F` | `#FF6B72` | Window closing, destructive |
| `info` | `#1A5FD0` | `#6EA8FF` | Neutral system info, focus ring |
| `docky` / `docky-ink` / `docky-tint` | `#F2661F` / `#A3410B` / `#FFF1E8` | `#FF8A4C` / `#FFA370` / `#2B1A10` | Docky only: his avatar, his note header and tint. Never money, never a send button |

Deal-type accents (dot, icon and tint pill): brand deal blue `#2F5BEA`, coaching teal `#0B8A7E`, course orange `#C25E00`, other sale pink `#C2316D` (lighter equivalents in dark).

**Dark hero cards.** `HeroCard` is a fixed near-black card (`hero`) with a radial glow: emerald for money heroes (`.dd-hero-glow`), the brand orange (`glow="brand"`, `.dd-hero-glow-brand`, `hero-brand` text) for heroes that aren't money, such as Your voice and sign-in, and `cool` adds a blue one that looks the same in both themes: Today's "Money in your DMs right now", Revenue's month total, Voice match, the sign-in panel and All creators' recovered total. Inside it, text is `on-hero` (secondary text at 55–70% opacity), money is `hero-money`, accents are `hero-accent` with `on-hero-accent` text, alerts are `hero-alert` on `hero-alert-tint`, and buttons use the `hero` and `on-hero` variants. The `--dd-hero*` tokens never switch with the theme.

### 2.2 Type

Geist for every word and number (Noto Sans Devanagari as the Hindi fallback; Geist Mono only for keyboard hints). Money uses tabular figures and tight tracking, never a serif.

| Role | Phone | Desktop (≥1024) | Weight |
|---|---|---|---|
| `display-xl` (large title) | 34/40 | 30/36 | 700 |
| `display` | 28/34 | 26/32 | 700 |
| `title` | 22/28 | 20/26 | 650 |
| `heading` (group titles) | 17/22 | 15/20 | 600 |
| `body` | 16/22 | 14/20 | 400 |
| `message` (bubbles) | 16/22 | 15/21 | 400 |
| `label` / `button` | 15–16 | 14 | 500 / 600 |
| `caption` | 13/18 | 12/16 | 400 |
| `money-hero` | 44/48 | 52/56 | 600 |

Body text is 16px on phones (no iOS zoom on focus) and 14px on desks, where density matters.

### 2.3 Shape, elevation, spacing

- Radii (v4): `rounded-card` 14 for cards, grouped lists and heroes; `rounded-2xl`/`rounded-xl` 12 for wells, notes and icon tiles; `rounded-lg` 10 for inputs and medium buttons; `rounded-md` 8 for small buttons and segmented thumbs; sheets 20 at the top on phones. Chips, tags, toggles, avatars and dots stay round.
- Elevation: `shadow-card` (a 1px hairline edge plus a soft lift) for grouped lists and cards, `shadow-raised` for heroes, sheets and the send knob, `shadow-control` under outlined controls. Hairlines divide rows inside a card; deliverables and other items inside a card are outlined, not grey wells.
- Buttons (v4): rounded rectangles; `sm` 32px, `md` 40px on desks and 44px on phones, `lg` 48px. Primary is ink, money is emerald, secondary is white with an outline; no glows.
- Gutters: 16px phone, 32px desktop. One page container, 1200px, so every page starts at the same left edge. Narrow pages (About you 920, Activity 900, the draft queue 820) stay left-aligned inside it; focus screens (onboarding, review, public links) stay centred at 560–640.

### 2.4 Motion

Durations: press 140ms, row 220ms, send 260ms, sheet 340ms, stamp 520ms, money count-up 800ms. Easing: `--ease-dd-out` for entrances, `--ease-dd-spring` for the switch thumb, the send knob and the "sent" stamp. Everything respects `prefers-reduced-motion` (counters show the final value, slides snap, shimmer stops).

Signature moments:

- **Slide to send** (touch): the knob drags the orange brand fill across the track; at 86% it commits, vibrates 12ms and turns into "Sending…". Keyboard and screen readers activate it as a button.
- **Undo drain**: the sending bar drains over the undo window (5/10/20s, set in Settings).
- **Sent stamp**: a check pops in (`dd-stamp`) next to "Reply sent to @handle".
- **Money count-up**: hero totals count up once per session.
- **Leak scan**: a dark scanning screen with live counters, then the reveal total.

## 3. Components

Kit (`components/kit.tsx`):

- `Logo`: the orange D mark from dealdock.io (`public/brand/d-mark.svg`, the gradient #FFAA32 → #F45B0B). `variant="mark"` is the bare D, beside the "DealDock" wordmark at the top of the sidebar and on sign-in; `variant="tile"` is the white D on the orange app tile (#FFA233 → #F2500A), as in the favicon and app icons. The sidebar's top holds only the mark; the signed-in person, their plan, appearance, keyboard shortcuts and sign out sit in the account menu at its foot.
- `LargeTitle`: eyebrow, large title, accessory on the right, subtitle under both.
- `Group`, `GroupLink`: the inset grouped list with a heading, an optional description and an optional action; `bare` keeps the heading without the card, and its `id` is a link anchor (`/settings#goal`).
- `HeroCard`: the dark hero card (above), with `flat` for a band or panel without corners and shadow. One per screen at most: Revenue's month total. Today and All creators use `MetricTile`s instead.
- `MetricTile`: a light card with a label, a large value, a short line under it, an optional visual on the right (a ring) and an optional footer (a value strip, a pill); a link when it has an `href`. Rows of three (Today) or four (All creators); on phones Today's row scrolls sideways with snap.
- `ConversationRow`: three lines, one job each. Who: the avatar with its channel's mark on the corner, the name with the verified tick, and the value. What they said: an email's subject in bold first, a DM's message as chat. Where it stands: label dot, stage, state ("Draft ready" in the brand colour), the reply window, and on agency views the creator at the end. A conversation whose window is about to close gets a red bar on its left edge instead of a ring.
- `ChannelMark` (`ui/channel-mark.tsx`): Instagram is Meta's glyph, unaltered (official shape and gradient). Email is a mail icon on a blue tile, never the Gmail logo, which needs Google's approval (D2); "Gmail" stays in words. It sits on the avatar's corner (`Avatar channel`), in the thread header ("Instagram DM" or "Email"), and in the inbox's All · Instagram · Email switch, which shows only when a creator has both.
- `ValueStrip`: a horizontal strip whose segments are the waiting conversations sized by value; tapping a segment opens it (All creators).
- `ValueBreakdown`: Today's "In your DMs" footer. A stacked bar by kind of conversation (the two biggest kinds, then Other) with a legend naming each, its count and its lower estimate. The tile's total reads "₹7.4L or more".
- `VoiceNote`: waveform bubble with play/pause and progress, used for voice notes and recorded takes.
- `ListenButton`: plays a speaking-voice preview of a short text; a second press stops it.
- `SlideToSend`, `VoiceProvenance`, `Stat`, `Tag`, `LabelDot`.

### 3.1 Docky (12 December)

Docky is DealDock's deal assistant, the orange mascot from dealdock.io (`components/docky.tsx`). He listens (the headphones), sorts, estimates and prepares; the creator decides and sends.

- **Two voices.** Docky's words are private notes to the creator, in `DockyNote` ("Docky · Only you can see this"). What goes out (drafts, replies, invoices, pitches) is the creator's, "In your voice", unchanged.
- **Fixed places only:** Today's briefing card (Docky, the greeting, one summary line and at most three numbered rows: a broken connection, the reply to send first, the most overdue payment, then Check these), "Docky's read" in a conversation (the right panel on wide desks, a compact note with Details folded in on phones and narrower desks), the empty inbox pane (happy), onboarding (waving and watching the pointer on the welcome, thinking during the Leak Scan, excited on the reveal), empty states (wink on an empty list, curious when nothing is set up), scam warnings (focused, head only), Check these (thinking, head only, in a tinted line under the title), errors (sad) and the missing-page screen (thinking). Never a pop-up, never a chat he opens himself, at most one Docky moment per screen.
- **The rig:** the cut-out rig from the dealdock.io Docky kit (marketing repo, `docky/rig-kit`): a `docky-body.webp` body, raster face parts (eyes, arcs, mouths, blush) placed on a 440×540 SVG, and vector strokes. `/public/docky` holds the files; never redraw the body in code, and keep each file under 40 KB. `Docky` takes `mood`, `size` (width in px), `variant` (`full` or `head`), `wave`, `still` (blink only; the default under 72 px and for heads) and `follow` (eyes follow the pointer). Extras (question mark, dots, rays, confetti, zz) show only on full-body Dockys of 56 px and up. `DockyMark` is his head in a round docky-tint disc, for notes and panels. He is always decorative (`aria-hidden`); the words next to him carry the meaning. Motion stops under reduced motion.
- **Moods:** the kit's twelve, `happy`, `laughing`, `excited`, `curious`, `thinking`, `focused`, `love`, `surprised`, `wink`, `sad`, `sleepy`, `celebrating`, plus `concerned` (a vector face added in this app on 13 Dec 2026: brows raised at the middle, a small soft mouth). All stay friendly; sad is for errors only, focused for scams only.
- **Today's mood** comes from `todayMood()` (`lib/docky-brief.ts`, unit-tested), first match wins: thinking while loading, celebrating for ten minutes after a deal is recorded or paid, concerned only when a broken connection is all there is (14 Dec: the user found him sad on a good day; the broken account has its own red row, so his face follows the day, not its worst row), wink when nothing waits by day and sleepy from 22:00 to 06:00, excited when a big one is the reply to send, otherwise happy.
- **Motion moments**, one at a time and none under reduced motion: he waves once on the first visit of the day, hops once (`hopKey`) when a brief item is done, follows the pointer on Today on desks (not while concerned), and fades between faces. In the composer his head shows "Rewriting…" while a draft is written.
- **Tone:** short and plain, first person ("I'm not sure about these"), no guilt, no streaks, no celebration beyond a happy pose. Safety notes (scams, closing windows) stay; tips can be dismissed.
- **Colour:** `docky` tokens on his surfaces; he shares the brand's orange family. Money stays emerald; an estimate inside a Docky note uses estimate wording ("Could be worth"), not the money colour.

UI (`components/ui/*`): `Button`/`IconButton` (primary, money, secondary, tinted, ghost, danger, danger-ghost for quiet destructive actions, hero and on-hero inside a `HeroCard`; sm 32 / md 44 / lg 52), `Sheet` (native `<dialog>`, bottom sheet on phones, centered or side panel on desks, discard guard when dirty), `ConfirmDialog`, `Menu`, `Popover`, `Segmented` (≤4 options), `Chip`, `TextField`/`TextArea`/`Select` (label above, helper and error linked), `MoneyField` (every amount input: the currency symbol in its label, digits and a dot only, parsed to minor units, one error message), `DealTypeSelect`, `Switch` (iOS, 50×30), `MoneyValue`/`MoneyCounter`, `Avatar`/`SenderCard`, charts (`Sparkline`, `AreaChart`, `Bars`, `StackedBar`, `ProgressRing`), `Skeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`, `Toaster`.

Shared sheets: the deal sheets in `components/deals.tsx` record a deal from a conversation (paid now, or tracked until paid: due date, deliverables, collapsed terms, "Fill from conversation"), ask for payment and mark it paid (with TDS for INR); the invoice sheets in `components/invoices.tsx` create an invoice from a deal (full, advance, then balance) with a live tax preview, show an on-screen preview, send it with a cover note and mark it paid; `SaleSheet` (`components/sale-sheet.tsx`) edits a sale in Revenue; the goal editor (`components/goal-editor.tsx`: `GoalSheet` in Revenue, `GoalField` in Settings) sets the monthly goal.

Avatars: no photo means a monogram, a soft tint of one of ten hues with the initials in a deep shade of it (55% hue, at least 5.8:1 on the tint in both themes), picked by a hash of the handle so the same person always looks the same (v4; v3 used saturated gradients). A verified badge shows when Instagram says so.

## 4. Screens

Navigation: phone tab bar (Today, Inbox, Revenue, You); desktop sidebar (Today, Inbox, Revenue · Studio: Your voice, Offers · Creators: All creators and one link per creator with waiting counts · Settings). Conversations and Check these hide the tab bar. With `dealsWorkspace` on, Deals follows Inbox in the sidebar and gets its own phone tab; with `creatorKnowledge` on, About you closes Studio (and the phone's studio links under You).

| Screen | Route | Job |
|---|---|---|
| Today | `/` | Docky's briefing card (greeting, one summary line, at most three numbered things to do), three metric tiles (in your DMs with the labelled breakdown, recovered this month with the goal ring, owed to you with overdue), then a main column (Needs your reply, Looks agreed, Deals in progress, rights and results, Follow-ups due, Pitch again) beside a sticky side column on wide desks (Finish setting up while steps are left, Check these and comment leads shortcuts). On phones the side column comes first |
| Inbox | `/inbox` | A creator picker beside the title (Roster), search, the All · Instagram · Email switch when both exist, underline view tabs in action order (Needs you, Follow-ups, Check, Comments where keywords are set (§4.3), Waiting, Closed; each conversation sits in exactly one, so a due follow-up leaves Waiting), Big ones first; the Check view starts the one-at-a-time sort; j/k and "/" on desks; on desks /inbox opens the top conversation of the current view, so the reading pane is never empty |
| Conversation | `/thread/:id` | On wide desks (1380 px and up, so the chat keeps room for the composer) a right panel holds the sender, labels, Docky's read, the deal stage and Record a deal; narrower screens keep the sender header and Docky's compact note above the messages. Sender header and profile, day-grouped history with voice notes and transcripts, deal-signal, nudge and possible-scam banners, deal cards (stage, next deliverable, one primary next step: terms recap, ask for payment, remind or mark paid), the draft composer (an editor on a neutral card, not a chat bubble: "Reply draft · to @handle", "Not sent", "In your voice" in neutral grey with an orange waveform, "Docky put in" listing what the draft used and what it lacks with a link to fix it, four steering chips with the rest under "More reply options", and "Tell Docky what to change…" for a free-text steer of up to 200 characters; it folds to one line as soon as you scroll up, and opens again when you scroll down past the end or press Review; on screens under 820 px tall the editor stops at 24% of the height), "Why this draft", voice-note toggle, "Approve & send" on desks and slide to send on touch, with undo, learned-from-your-edit hints, record a deal. Email threads show the subject and attachments and reply as email |
| Check these | `/review` | One uncertain message at a time: confirm (Y), relabel (1–7), skip (N) |
| Revenue | `/ledger` | Month total hero with goal and where it came from (by type), trend bars that fill their card, Owed to you (open deals, due and overdue, mark paid, remind; owed counts unpaid invoices with their tax), Add a deal (for deals agreed outside DealDock), sales list with edit and undoable delete, CSV export, Coaching and courses, This week (median first reply, drafts sent with light edits) |
| Your voice | `/voice` | Voice match trend, edits to confirm, rules (pin, edit, turn off), how you write (measured + adjustable style), try it, speaking voice (record three takes, listen, AI label), replies it learns from, pause or stop learning |
| Offers | `/offers` | The rate card drafts quote from: price ranges, links, availability, add-on prices (brand offers), pause, and the private rate-card link |
| Deals | `/deals` | Flag `dealsWorkspace` (§4.4): This week (what's due in 7 days, late first), then every deal grouped by what it waits on (To make, With the brand, Ready to post, To invoice, Waiting for payment, Done, five shown) |
| Deal | `/deals/:id` | One deal: its deliverables with status, dates and the next step, the brand's brief as a checklist, money and terms, and a link to the conversation |
| About you | `/about-you` | Flag `creatorKnowledge` (§4.4): you, your audience, usual terms, what you won't promote, busy dates and questions you get asked, each edited in a sheet; brands from paid deals, read-only. Roster picks the creator |
| Rate card | `/rates/:token` | Public and read-only, for brands with the link: the creator, their active offers and add-on prices; "not available" once the link is off |
| All creators | `/roster` | Agency desk: four metric tiles (recovered, in DMs, need a reply, to check), a card per creator, one biggest-first queue across creators |
| Settings | `/settings` | Four groups shown one at a time (Connections, Your business, Preferences, Workspace): a group index with its sections on desks, group tabs and a "Jump to a setting" picker on phones. A link to a group or to any section (`/settings#billing`) opens its group and scrolls to it. Profile, studio links (phone), Instagram accounts, Email (a Gmail inbox per creator), What you sell (per creator on Roster), Billing details (tax registration, how brands pay, invoice numbers; per creator on Roster), notifications, follow-ups and region, monthly goal, people to skip, team, plan, appearance and sending, your data |
| Activity | `/activity` | Who sent what (with draft vs sent), sales, sorting and settings changes, by day, filterable by kind and person |
| Onboarding | `/onboarding` | Welcome (currency guessed from the time zone, Change to pick), "Where do your deals arrive?" with Instagram and Gmail side by side (either alone is enough; pilot tester checklist while `instagramOpenAccess` is off, or "connect later"), what you sell, voice consent, the leak scan over the last 30 days, the reveal with "Where it is" by kind; with nothing connected it ends on "You're set up" |
| Sign in | `/sign-in` | Dark brand panel (desktop) and Clerk's form in the house style |

### 4.1 Renewals and the coach pipeline (7 November)

No new screen or navigation item: both live where the work already is, and nothing sends on its own.

- **Pitch again (Today).** One quiet row per brand worth pitching again: "Pitch @brand again", what they paid and when, then "Draft a pitch" and "Not now". A brand is due 60 days after it paid (30 from 1 September to 15 October, while festive budgets are set), within a year, with no open deal. "Draft a pitch" opens the conversation with a "Pitch again" draft, usually in the copy-to-Instagram handoff since the reply window has closed; a deal agreed elsewhere gets a sheet with the pitch to copy. Sending or copying it takes the brand off Today. Neutral, never emerald: it is a suggestion, not money.
- **Stages.** Coaching and course conversations go Lead, Qualified, Booked, Paid. Rows show the stage as a small chip after the label dot (neutral; Paid takes the money tint). The conversation has a four-option Stage control under the sender intro; a booking or payment tool that reports back only moves it forward.
- **Coaching and courses (Revenue).** A compact card with a count per stage for the conversations still open or waiting; each count opens the inbox at that stage, where a chip row switches stage and "All conversations" brings back the view tabs.
- **A reported payment.** In the conversation it is a money banner, "Paid ₹4,999 through Razorpay", with "Record the sale" (the deal sheet, already paid, the amount filled when it is in the org's currency) and "Dismiss". It stands in for "Looks like this closed".
- **Booking and payment links (Settings, owners).** Connected tools with their last activity; payments that matched no conversation, each with "Match to a conversation" and "Dismiss"; and "Connect a booking or payment tool": pick the tool, then short numbered steps for that tool. The address is shown once, with a copy button. Steps quote the tool's own menu names exactly; DealDock's own words stay plain ("address", "access key", "signing secret").

### 4.2 Rate card, rights and results (7 November)

Three things that protect a brand deal after the yes. Each shows one next step; the details sit behind a fold or a sheet.

- **Add-on prices (Offers).** A brand offer's sheet has an "Add-on prices (optional)" fold: usage rights and partnership ads per month, exclusivity per month, an extra revision round, rush delivery, raw footage. Each field carries the usual range as a hint, labelled typical rather than advice, worked out on the offer's starting price ("On ₹60K, that's about ₹9K–₹21K"). Drafts quote an add-on only when a brand asks and the price is set; otherwise the draft says the creator will confirm and "Why this draft" lists it as missing.
- **Rate card link (Offers).** A white card above the offers: "Create link", then the address with Copy, Open and a quiet "Turn off" (confirmed, because the old link dies). Roster adds a Creator picker; a solo creator sees none. The public page at `/rates/:token` is a phone-first single column: the dark hero with the creator's avatar and handle, then one white card per active offer (type dot, name, price or range, availability, details, add-ons in an inset well, "More details" link). No navigation, never indexed, and a calm "This rate card isn't available." once the link is turned off. In a brand conversation the draft row gets an "Add rate card link" chip that puts the link on its own line, with no new draft.
- **Usage and exclusivity dates (deal sheet).** Under "More terms", Usage and Exclusivity each get an end date beside the text. Today's "Rights and results" group shows "@brand's usage rights on 1 reel end 3 Mar" from two weeks before until a week after, with "Draft renewal" (the conversation opens with a "Usage rights" draft, usually in the copy-to-Instagram handoff; a deal agreed elsewhere gets a sheet with the note to copy) and "Done" (with Undo). A running exclusivity shows one calm note on the same creator's other brand conversations: "You agreed to exclusivity with @brand until 3 Mar: ‘No other skincare brands’. Check this brand doesn't compete." Inset, not red: it is a check, not an alarm.
- **Posts and results (deal card, past deals, Today).** Once something is delivered, the deal card shows a "Posts and results" row ("1 of 3 posted"). Its sheet takes one deliverable at a time: Mark posted (link and day), then Add results (views, reach, likes, comments, shares, saves, typed from Instagram's insights), or "Fetch from Instagram" when the API has the permission (never for stories, whose insights last a day). A disclosure checklist after India's ASCI rules sits in a fold; "Copy results" gives plain text for the brand. Today asks "Add results for 1 reel for @brand" a week after posting ("Story results are easiest to grab now" a day after a story). The invoice preview and PDF print a "Proof of delivery" section: each post's link, date and results, and the disclosure ticked.

### 4.3 Comment leads (7 November)

Someone comments a creator's keyword ("PRICE") on a post; DealDock drafts the one private reply Instagram allows, and a person sends it. Never ManyChat-style: nothing goes on its own. Shown only where the API says comment leads are on (`configured`, like Email).

- **Keywords (Settings › Comment leads).** "When someone comments one of these words on your post, DealDock drafts a private reply for you to approve." Chips like People to skip, with Add; up to 10 of 30 characters, any case, a whole word or phrase. Roster picks the creator first ("Keywords for"). A footer note: one private reply per comment, within 7 days, never sent on its own.
- **Comments (Inbox tab).** Between Check and Waiting, only where keywords are set or leads exist; its count is the comments still waiting for a reply. A one-line intro and a "How private replies work" fold (one reply per comment, within 7 days; it lands in their messages or message requests; their answer arrives as a normal conversation). One comment is open at a time, the soonest to close first and the next once it is answered: handle, the quoted comment, time left (red in the last 6 hours, like a closing reply window), "View the post", then the draft in the neutral draft bubble with "In your voice", missing facts in a waiting-tint box, and slide to send / "Send privately" (⌘↵ inside the box) with the usual undo window. "Skip" and "Draft again" sit quietly underneath; Skip leaves at once with Undo. "Sent" is a fold with what went; "Too late to reply privately" is a flat inset well with grey faces and one "Clear". On desks the right pane says to reply in the list.
- **Today.** One neutral row in the right column, "4 people commented PRICE", opening the Comments tab. Info tint, never emerald: a comment is a lead, not money.

### 4.4 Redesign v2: Docky's read, Deals and About you (13 December)

Three features, each behind its own flag and off until reviewed. In the demo, Settings › Previews turns each on in that browser.

- **Docky's read (`dealRead`).** In a money conversation with no deal yet, Docky's note and the panel show what the message asked for ("Reel + 2 stories"), the closest price on the rate card or the exact quote, their budget only when they named one clear amount, what's missing (so the reply asks), what to watch (scam signs, a clash with a running exclusivity) and the dates they named. "Use in reply" asks Docky to redraft with the quote. Docky's face follows the read (curious while things are missing, concerned on a red flag). It comes from classification, with no extra model call, and only facts the message said are stored; the price and exclusivity checks run when the conversation is served.
- **Deals (`dealsWorkspace`).** Content (a reel, a post, a story) moves through four stages, one tap at a time: To make, With the brand ("Sent to the brand"), Ready to post ("Brand approved") and Live ("Posted"). A service (a session, an event, a live) has two: To do and Done ("Mark done"). Results sent is recorded, not a step. The stored status keeps its six values, so older deals read the same. Draft date, go-live date and revisions used are in the deliverable's sheet. A post or results already recorded wins over an earlier status. Stage tags are neutral, review (with the brand) or info (ready): a live post is done, not paid, so never emerald. Today's "Due this week" replaces "Deals in progress", an inbox row shows the next date ("2 stories draft due tomorrow", waiting tint when late), and the conversation panel lists the deal's deliverables once it is agreed. The brief is a checklist (talking points, hashtags, accounts to tag, links, discount code, don't say or show, product sent and arrived) next to the ASCI disclosure items. Neutral throughout: work, not money.
- **About you (`creatorKnowledge`).** A form, never a questionnaire to finish: each section shows "Not added" until filled and edits in its own sheet. Drafts get the filled facts and, per message, up to three matching answers from "Questions you get asked". In the composer, a fact a draft lacked links to its section ("Add it"), and a used answer shows as "Your answer to …". A brand in a category the creator won't promote gets a check note, not a refusal. Today offers "Tell Docky about you" as an optional setup step: it never counts toward "x of y done", and once the required steps are done the card reads "You're set up · One more, if you like". Solo creators only; Roster fills it per creator from All creators.

### 4.5 Brand approvals (`brandReview`, 14 December)

Off until tried with a pilot brand; needs `dealsWorkspace` (links are made on the deal page).

- **The creator.** A content deliverable still to make has "Get approval": paste the draft's link (Drive, Dropbox, Frame.io) and an optional note, and DealDock makes a private page and the words to send. DealDock never sends it: "Copy message", or "Add approval link" in the conversation's steer row puts it in the reply the creator approves. While a link is open, the deliverable is With the brand, and the one-tap step steps aside for the link's line ("Approval link sent 2h ago. Waiting on Pune Run Expo." with Copy message and Turn off).
- **The brand's page** (`/approve/<token>`, no login, not indexed): the creator, the deliverable, "Open the draft", the brief it was made to (no amounts, no contact details), the revisions included and used, then Approve or Ask for changes (a note of at least three characters) and an optional name. A link answers once and lasts 30 days; a new link ends the open one.
- **What the answer does.** Approve moves the deliverable to Ready to post; Ask for changes moves it back to To make and counts a revision. The deal page shows the answer and who gave it ("Meera approved draft 2"); past the included revisions, "Copy note on extra revisions" offers a polite note that asks before billing. The creator gets a push (the "Big money DMs" toggle; the note stays off the lock screen), and Today lists "Brands answered" until the post goes up or a new draft goes out.
- **Read from the conversation.** When a brand's latest message reads like an approval or a change request of a draft that's with them, the conversation offers "Mark approved" or "Count a revision", never a silent change.
- Review tint for the suggestion; "Approved" and stage tags in info, never emerald.

### 4.6 Posts and payments Docky noticed (`postDetection`, `paymentDetection`, 14 December)

Both off until checked on real accounts. Each is a question with a yes and a no; nothing changes until the creator answers, and nothing is sent.

- **New posts (`postDetection`).** DealDock reads the creator's last 25 posts when Today or a deal page opens (at most every 30 minutes per account). A post is asked about when it tags the brand, uses their code or their hashtag, plus enough else (#ad, posted around the go-live date, the right format) to be sure, and only for a deliverable that isn't live yet. Today's "New posts" asks "Is this the 2 reels for Pune Run Expo?" with the caption, why Docky thinks so and "View post"; the deal page asks under the deliverable ("Docky spotted a post that looks like this one."). "Yes, it's live" sets the deliverable Live with the post's link and ticks the brief and disclosure items the caption shows (the toast says which); "Not this" means DealDock never asks about that post again.
- **Looks paid (`paymentDetection`).** A message that reads like money arrived ("Payment done, UTR …", a bank alert naming the brand) on an open deal shows on Today and on the deal page, with the amount, the sentence and where it came from. A message in the deal's own conversation counts on its words; any other needs the exact amount a deal owes or an invoice's total. "will pay" and "not yet" never count. "Mark paid" opens the usual sheet (the invoice the amount matched, else the open one), so the creator still says what arrived; "Not a payment" hides it. Emerald on the Mark paid button only: the hint is a question, not money.
- **Ready to invoice** (with `dealsWorkspace` and `invoices`). Today lists deals where everything is delivered and nothing is billed yet: "All 3 delivered · ₹80,000 to invoice", opening the deal.

### 4.7 The desk and the year (phase E, 14 December)

- **Today.** The summary sentence starts with what changed since the last visit on this browser ("Since your last visit: 3 new money messages, ₹75K paid, 1 draft approved by brands, 1 post live."), and falls back to what could be waiting. The Owed card's footer says how much is late and who owes most. With `draftQueue`, Needs your reply's link becomes "Review N drafts".
- **Ready drafts (`draftQueue`, `/drafts`).** One money message at a time, biggest first, fixed when the page opens: their message, Docky's draft in an editable box, then Approve & send (mod+Enter), Open conversation and Skip. Approve & send is the conversation's undoable send, shown as a toast with Undo; Undo brings the draft back with the creator's edit. A draft with a job beyond a reply, a closed reply window, an account to reconnect or voice consent off shows why and leaves only Open conversation. The end says how many replies went.
- **Deals.** A search over brands, handles, deliverables and invoice numbers, and on Roster a creator picker. Talking lists money conversations with a back and forth and no deal yet (not closed, not scams, not paid leads). A deal due this week shows there once, not again in its stage group, and each group says what it adds up to ("₹70,800 owed").
- **Revenue › Year and tax (`revenueReports`).** "By month | Year and tax" in the header. Presets (this and last financial year, Q1 to Q4) and "Months…" for any range up to two years, kept in the URL. Earned with a bar per month (amounts above the bars from md up, a year at most), For your accountant (invoiced before tax, GST charged, TDS withheld, and a note that barter isn't counted), By brand with days to pay (top ten, then "Show all"), and "Export for your accountant".
- **Offers.** On Roster, "Offers for" shows what one creator's drafts quote. A shared offer has "Price per creator": the same offer with that creator's price, which replaces the shared one for them only ("@rohan.cooks has their own price"; "replaces the shared price").
- **All creators.** A table sorted by any column (Possible in DMs, Owed with what's late, Due this week, Earned this month), with Inbox or Reconnect and the voice, About and revenue links; on a phone, one card per creator and a "Sort by" picker.
- **Check before you reply.** A brand deal from a personal email address, a very small account or a borrowed brand name, when it also claims to be a company, gets a quiet note in the conversation's header. It never blocks a reply.
- Wide tables scroll inside their card (`.dd-scroll-x` is positioned, so hidden labels never widen the page).

## 5. Accessibility

- Contrast: every text token passes WCAG AA (4.5:1) at small sizes on white, canvas, inset and its own tint in both themes; the app has a clean axe (wcag2a/aa) scan in demo mode. White text on the dark hero stays at or above 55% opacity for captions only.
- Every icon-only control has an accessible name; the slide-to-send knob is a real button named "Approve & send" with a description of who it sends to.
- Sheets are native dialogs (focus trap, Escape, focus return). Menus support arrows, Home/End and type-ahead.
- Touch targets are at least 44px (`dd-hit` extends small controls).
- Money is never colour-only: confirmed amounts are labelled and estimates read "est." or "at least".
- Hindi and Hinglish text gets `lang="hi"` when it contains Devanagari.

## 6. Copy

Write from the creator's side: "Money in your DMs", "Record a deal", "People to skip", "Check these". Say exactly what happens ("Reply sent to @handle", "Approval recorded. Instagram hasn't confirmed it yet; DealDock won't send it again."). Errors say what went wrong and what to do. Never: "AI", "leverage", "seamless", sparkles, exclamation-heavy celebration.
