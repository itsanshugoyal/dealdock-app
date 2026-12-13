# Docky, the app redesign and the landing-page gaps: plan

12 December 2026. Draft for the founders to decide on before any code. Nothing here is built.

What this is based on: a walk through dealdock.io (desktop, every section and the FAQ answers), the app in demo mode (Today, Inbox, a conversation, all five onboarding steps and the Leak Scan reveal, light and dark, desktop and phone), the code for each promise the site makes, `DESIGN.md`, `pending.md`, the earlier research in `docs/research/`, and a web search on mascots, onboarding and competing creator inboxes (sources at the end).

---

## 1. The five things that matter most

1. **The site and the app look like two different products.** The site is warm cream, an orange "D" mark, a serif headline and an orange 3D mascot. The app is a green speech-bubble logo, cool grey or near-black, Geist only, emerald as the one colour. Someone who clicks "Apply" on the site lands in something that doesn't feel like what they signed up for. This is the biggest UX problem, and it is a brand decision, not a component fix (section 6).
2. **Docky is the site's main character and doesn't exist in the app.** The site says "Docky finds buying intent…", "Docky drafted a reply", and every insight card is signed "Docky · Only you can see this". The app has no Docky, and `DESIGN.md` §1.6 says the opposite: "The AI is invisible." That rule has to be rewritten before Docky can go in (section 2).
3. **The app's best screens are too dense.** Today has eleven groups (hero, recovered, needs you, deals in progress, looks closed, follow-ups, pitch again, rights and results, coaching stages, check these, comments, this week). Each one is good alone; together there is no clear "do this first". The site's promise is "one alert, with a price".
4. **The site shows things the app can't do yet, or does differently** (section 3): the deal brief card in a conversation, a morning brief, invoice "seen" tracking and pay links, a tone slider, "written like your last 14 replies", the export bundle. Some are small UI work; some need the backend; two (Gmail, invoices) are built but switched off in production, so the site promises what a pilot creator can't use today.
5. **Onboarding asks before it gives.** It opens with a currency picker, then Instagram, prices, consent, and only then the Leak Scan, which is the moment that sells the product. The scan reveal shows a total and three rows, but not the "every brand deal, lead and sale… added up" breakdown the site describes.

---

## 2. Docky in the app

### 2.1 Who Docky is

Docky is the creator's **deal assistant who works behind the glass**: he listens (the headphones), sorts, estimates and prepares, then hands everything to the creator. He never speaks to the creator's contacts. That gives one clean rule the whole app can follow:

| Voice | Where | Look |
|---|---|---|
| **Docky** (private, to the creator) | Notes, briefs, warnings, tips, empty and loading states, onboarding | Docky avatar, "Docky · Only you can see this", warm accent |
| **You** (what goes out) | Drafts, sent replies, invoices, pitches | Your avatar, "In your voice", emerald (money) styling as today |

So a draft is never "Docky's reply". On the site it says "Docky drafted a reply", which is fine as a label, but the bubble itself stays yours.

### 2.2 Rules (so he's Duo, not Clippy)

The lesson from Clippy, and from recent research on proactive assistants, is that people mind **interruptions and frequency**, not the help itself. So:

- **Fixed places only.** Docky shows up in set slots (a brief card, an empty state, a banner). He never pops up over what you're doing, never animates to get attention, never opens a chat by himself.
- **One Docky moment per screen.**
- **He says something only when it's useful**: money at risk, something missing, a scam, a step to finish. No "Hi! Need help?".
- **Every note can be dismissed**, and a "Show fewer tips" setting turns off the coaching ones (the safety ones, scams and closing windows, stay).
- **No guilt.** Duolingo's owl is allowed to guilt-trip; Docky isn't. No sad faces when you miss a reply, no streaks.
- **Calm motion**: small idle movement at most, nothing when `prefers-reduced-motion` is on.
- **Copy in his voice stays short and plain**, in the house style of `DESIGN.md` §6: "Glowkind didn't say when they want to post. Your reply asks." Not "Heads up!! 🚀".

### 2.3 Where he appears

Highest value first.

1. **The deal brief in every money conversation** (the site's signature card, missing today). Above the draft: what they asked for, usage, what's missing, the estimate, and the reply window, signed by Docky. It replaces the scattered estimate chip, "Looks like a brand deal" and much of "Why this draft".
2. **Onboarding guide.** One small Docky at the top of each step with one line of why the step matters; the big Docky, wearing his headphones, during the Leak Scan ("Listening to your last 30 days…"), then a happy pose on the reveal.
3. **Today's top card: "Docky's brief".** One to three things, most money first: "Reply to Monsoon Athletica before 7 pm, about ₹1.2L–2.5L", "Tea Leaf is 6 days late on ₹70.8K: a reminder is ready", "2 messages I'm not sure about". Everything else on Today moves below or into Inbox and Revenue (section 4).
4. **Empty states.** Inbox zero (Docky relaxing: "Nothing waiting. I'll ping you when something could pay."), nothing connected (Docky holding an unplugged cable), no deals yet, no offers yet. Each with one button.
5. **Warnings.** Possible scam (Docky alert pose and one line why: "Asks you to pay a fee to join"), reconnect Instagram (unplugged), reply window closing.
6. **Check these** (`/review`): Docky asks: "Is this a brand deal? I'm not sure because…". That frames the creator as teaching him, which is true (it trains the labels).
7. **What he learned.** After an edit: "Noted: you sign off with '– D'. Keep doing that?" This is already in the product as learned-from-your-edit hints; it just gets his face.
8. **Notifications and the app icon badge.** Push titles stay factual ("New deal, est. ₹1.2L+"), with Docky as the notification icon so people recognise him on the lock screen, as the site shows.
9. **Errors, offline and 404.** Docky unplugged, plain words on what to do.
10. **Later, behind a flag: "Ask Docky"** in the ⌘K palette, answering questions about your own data ("Who still owes me?", "What did Glowkind pay last time?"). It only reads; it never sends. This is a new surface and needs its own design round.

### 2.4 Art needed

The site has one pose (`/docky/docky.webp`, plus `-sm` and `-xs`), and the marketing repo at `D:\code\DealDock` is from 22 November and has no Docky files. For the app he needs a small set, same 3D style, transparent background, at 3 sizes (24, 64, 160 px):

`neutral` · `listening` (headphones on, for scans and loading) · `happy` (reveal, paid) · `alert` (scam, closing window) · `thinking` (not sure, Check these) · `relaxed` (inbox zero) · `unplugged` (disconnected, errors) · `pointing` (onboarding, empty states).

Plus a flat 2D head mark for 16–24 px uses (avatars on cards, notification icon), because a 3D render becomes mush at that size. Who makes these (the original artist, or generated and cleaned up) is an open question (section 8).

---

## 3. What the site promises vs what the app does

| Site promise | In the app today | What to do |
|---|---|---|
| Six labels: brand deals, coaching leads, other sales, course questions, possible scams, fans and spam | Labels exist; Check these relabels with 1–7 | Make the names identical on the site, in the inbox and in Check these |
| A value range on every money message | Yes | Keep |
| **Deal brief card**: asks for, usage, missing, estimate, reply window, signed Docky | Spread across an estimate chip, "Looks like a brand deal" and "Why this draft" | **Build** (section 2.3 #1) |
| "Written like your last 14 replies" | "In your voice" | Show the real number of replies the draft learned from (the data exists in the voice profile) |
| Tone: Shorter · Yours · Warmer | "Shorter", "Add my rate", "More reply options" | A small three-stop tone control; keep the rest under "More" |
| Slide to send, 5 seconds to undo | Slide on phone, button + Ctrl/⌘↵ on desktop, undo 5/10/20 s | Keep; matches |
| Midnight alert with a price | Push "New deal, est. ₹X+" exists | Keep; add Docky icon; confirm push on real phones (pending.md §5) |
| **"Brief ready · 7:02 AM"** morning brief | No daily brief; pending.md notes no digest scheduler exists at all | **Build** a morning brief (push + Today card), behind a flag, opt-in time |
| Invoice sent → **seen by brand** → reminder → paid timeline | Invoices exist but are **off in production** until a CA signs off; no "seen" tracking, no pay link page | Short term: change the site so it doesn't lead with invoices. Then build "seen" tracking and a hosted pay page when invoices go live |
| Deal progress timeline (enquiry → agreed → invoice → reminder → paid) | Deal card with stage and one next step | Add a compact timeline to the deal card |
| Leak Scan: every unreplied deal, lead and sale from 30 days, added up | Total and top three | Add the breakdown by label, and "Reply to the biggest" right there |
| Gmail in one inbox | Built, but off in production (Google verification pending) | Either show "Gmail: coming in the pilot" on the site, or finish Google's unverified 100-user setup first |
| Roster: creators see every reply sent in their name | Activity page + creator seat role | Verify a creator-seat view exists that shows only their account; build it if not |
| Export: messages.zip, deals.csv, invoices.pdf | "Download everything" (JSON) and revenue CSV | Rename to match, or change the site's picture; JSON is not a format creators can open |
| Delete with 7-day grace; cancel in Settings | Yes | Keep |
| English, Hindi, Hinglish | Yes | Keep |
| Prices: USD on the site | INR-first pilot, Razorpay + Paddle | Show ₹ prices on the site for Indian visitors |
| Apply with your Instagram username | Onboarding asks again; pilot tester checklist | Carry the handle from the site into sign-up and prefill it |

---

## 4. App improvements by screen

### Today
- Lead with **Docky's brief** (max three items). Then "Needs you" as a short list (top 5, "See all" to Inbox).
- Move "Deals in progress", "Looks closed", "Pitch again", "Rights and results" into **one "Deals" group** with one row per deal and one next step, collapsed after five.
- Move "This week", "Recovered", the goal ring and coaching stages to Revenue (they're review numbers, not today's work). Keep a single "Recovered this month" line.
- The dark hero card and the separate recovered card compete; keep one money hero.

### Inbox
- The view tabs (Needs you, Follow-ups, Check, Comments, Waiting, Closed) are good; on desktop the empty right pane says "Pick a conversation" with a "Start with Monsoon Athletica" button. Open the biggest conversation directly instead: one click less, and the pane is never empty.
- Rows show creator handle, label, draft state and window on one line; on narrower desktops it truncates. Show the window only when it's under 6 h, the draft state as an icon.
- Swipe actions on phone (done / waiting / not a deal), matching the buttons.

### Conversation
- Docky's deal brief above the draft (section 2.3).
- Make the draft area calmer: draft, tone control, then Approve & send. "Add my rate", "Add rate card link", alternatives, "Why this draft" go under one "More" menu.
- Deal timeline on the deal card once a deal is recorded.

### Revenue
- Gets the review numbers from Today: this week, goal ring, coaching stages, trend.
- Owed to you first (it's actionable), totals second.

### Your voice and Offers
- Both are strong but long. Add a Docky summary at the top ("I've learned 9 things about how you write. 2 need your OK.") and fold the rest.

### Settings
- Twelve-plus sections. Group into **Account**, **Connections** (Instagram, Gmail, booking/payment tools), **How Docky works** (what you sell, voice, follow-ups, people to skip, comment keywords, tips on/off), **Team and plan**, **Your data**.

### Everywhere
- A first-week **setup checklist** (connect Gmail, add your offers, turn on notifications, reply to your first deal, record your first sale) in Docky's brief until done. Checklists are still the most reliable activation tool.
- Hide flagged UI until flags load (already in pending.md; it causes flicker of invoice buttons in production).

---

## 5. Onboarding, redesigned

Goal: reach the Leak Scan reveal, the "aha", as fast as possible, and ask for everything else after the creator has seen value.

| # | Step | Change |
|---|---|---|
| 1 | **Welcome**, with Docky | "Hi, I'm Docky. I find the messages that could pay you." Three example rows as today. One button. Handle prefilled from the site |
| 2 | **Connect where your deals arrive** | Instagram and Gmail as two equal cards; connect one or both, at least one to scan. Pilot tester checklist stays on the Instagram card while `instagramOpenAccess` is off; the Gmail card shows only where this deployment has Gmail. A Gmail-only creator is a full creator account (backend change: today a Gmail inbox must belong to an Instagram account) |
| 3 | **Leak Scan** (moved up) | Docky with headphones, live counters that actually move by label. Currency and time zone are guessed from the browser and shown as one editable line, not a full step |
| 4 | **Reveal** | Total by label, top deals, "Reply to the biggest" |
| 5 | **Make the estimates yours** | What you sell + prices, framed as "Your prices make my estimates right", with the reveal re-estimating live as they type |
| 6 | **Drafts in your voice** | Consent, as today; then "Reply to the biggest" opens the first conversation with its draft |
| — | **After** | The setup checklist on Today covers Gmail, notifications, offers, team |

**Built (12 December).** The order that shipped differs from the table above in one place: prices stay before the scan.

`Welcome (with "Paid in …" and Change)` → `Connect (Instagram card, Gmail card)` → `What you sell` → `Drafts in your voice` → `Leak Scan` → `Reveal`. "Connect later" goes to What you sell, then "You're in".

- **Why prices stay first.** The scan's value estimates read the creator's prices when each message is classified. Asking afterwards would mean classifying the whole 30 days again, and the reveal would change under the creator's eyes. Moving prices after the reveal needs a cheap re-estimate first (pending).
- **Region** is one line on the welcome screen: the currency is guessed from the browser's time zone (rupees in India and wherever we can't tell, otherwise the local one or US dollars) and can be changed before "Get started", which creates the workspace. The demo keeps rupees, since its sample deals are in rupees.
- **Gmail alone is a full creator account.** An inbox connected with no Instagram has no owner and acts as the creator: voice consent, the scan and the reveal use it. Only one such inbox per workspace, and none once Instagram is connected; when the workspace's first Instagram account connects, it adopts the inbox. Roster workspaces still name the creator for every inbox.
- **Gmail's scan** uses the 30 days the inbox pulls when it connects, so it counts from the connection, and the reveal waits until Gmail has handed all of them over.
- **The reveal** adds "Where it is": one line per kind of lead (count and low-end total), adding up to the headline.
- **Docky** points on the welcome screen, listens during the scan and smiles on the reveal.

---

## 6. The visual direction

**Decided 12 Dec: none of A, B or C as written.** Keep the app's design system (DESIGN.md v3: neutrals, Geist, emerald for money, dark hero cards); the site's serif, cream canvas and editorial layout don't suit a SaaS app. Take only what makes the app better:

- **Docky** comes in, in the fixed slots of section 2.
- **One warm accent, `docky`** (the site's orange), used only for Docky's own surfaces: his avatar ring, the "Docky · Only you can see this" note header, and his tint on brief cards. Never on money, never on buttons that send. Emerald stays the only money colour.
- The fixes in sections 3–5.
- Any other colour change ships only if it reads better than today in both themes and passes AA contrast.

The logo is unchanged for now.

**Decided 12 Dec: onboarding offers Instagram and Gmail side by side.** A creator can start with either (or both); neither is required to finish setup. See section 5.

The options as first written, kept for the record:

**A. Bring the app to the site's look.** Cream/warm canvas, orange as the brand accent (Docky, the logo, Docky notes), emerald stays only for money, the serif for a few large titles, the orange "D" mark replaces the green logo. Most consistent with what pilots see first. Costs: a token and logo change across the app, and `DESIGN.md` v3 gets a v4; the last warm-canvas attempt was reverted on 4 Nov, so this must be a deliberate decision, not drift.

**B. Bring the site to the app's look.** Re-skin the site to the cool neutral + emerald system and restyle Docky in green. Cheapest in the app, but the site and Docky are the newer, stronger brand, and Docky is orange.

**C. Shared brand, separate moods.** Same logo, Docky and orange accent in both; the site stays warm and editorial, the app stays calm and neutral (cool canvas, Geist, emerald money), with orange used only for Docky and the brand mark. Like Mailchimp's site vs app.

**My recommendation: C.** It fixes the "two products" feeling (same mark, same character, same accent) without throwing away the app's tested system (contrast, dark mode, money-only emerald), and keeps money visually separate from Docky: orange = Docky talking, emerald = money and your words.

---

## 7. Order of work

Each item ships behind a flag where AGENTS.md requires one (new surface, risky change). The Docky visual layer is a restyle, not a feature, so it doesn't need one; the morning brief and "Ask Docky" do.

1. **Brand alignment**: decide A/B/C, logo and tokens, Docky art set, rewrite `DESIGN.md` §1.6 and §6 for Docky's voice.
2. **Docky in fixed slots**: deal brief card, empty states, warnings, Check these, errors.
3. **Onboarding re-order** with the scan first and handle prefill.
4. **Today simplification** + setup checklist; Revenue takes the review numbers.
5. **Conversation calm-down**: tone control, "More" menu, real "learned from N replies".
6. **Close site gaps**: Leak Scan breakdown, export names, deal timeline, creator-seat view, ₹ prices on the site.
7. **Morning brief** (flag `morningBrief`, off by default): scheduler, push, Today card.
8. **Invoice seen-tracking and pay page**: after the CA sign-off.
9. **Ask Docky** (flag, off by default): read-only questions over your own data.
10. **Landing page fixes** (in the marketing repo): see below.

### Landing page fixes
- Fix the React hydration error #418 in the console on load (a text mismatch, probably a time or date rendered differently on the server).
- Scroll-triggered sections render blank until they animate in (the "It knows a brand deal" and "What happens to one brand DM" blocks looked empty at first); show content by default and animate on top.
- Introduce Docky by name once ("Meet Docky") with what he does and doesn't do (never sends).
- Lead the story with what pilots can use today (Instagram DMs, drafts, deals); mark Gmail and invoices as "in the pilot" or "coming" until they're on in production.
- Add proof once the pilot has it: one creator quote and a real (anonymised) Leak Scan number.
- ₹ pricing for Indian visitors.
- The demo uses the creator's name "Maya" and the brand's "Mia"; a reader can mix them up.

---

## 8. Decisions needed from you

1. ~~**Visual direction**~~ Decided: keep the app's system, add Docky and his accent (section 6).
2. ~~**Docky art**~~ The founders will share the source files used for the site; the other poses build on those. Until then the app uses the site's existing render with a placeholder for missing poses.
3. **How much personality**: a quiet guide in fixed slots (this plan), or more playful (idle animations, reactions)?
4. **Morning brief and Ask Docky**: in scope for the pilot, or later?
5. **Gmail and invoices on the site**: soften the site now, or push to switch them on?

---

## Sources

- Mascots and empty states: [Userpilot on SaaS empty states](https://userpilot.com/blog/empty-state-saas/), [Appcues on value-first onboarding](https://www.appcues.com/product-adoption-academy/value-first-onboarding), [Why SaaS products add interactive mascots (vendor piece)](https://dev.to/mascotengine/why-every-saas-product-needs-an-interactive-mascot-in-2026-229c)
- Clippy and proactive assistants: [5 lessons from Clippy](https://medium.com/twentybn/5-lessons-from-clippys-failure-efc69297eac1), [Humanity vs. Clippy](https://thenewstack.io/humanity-vs-clippy-lessons-from-microsofts-failed-virtual-assistant/), [Designing proactive AI assistants for programming](https://arxiv.org/html/2410.04596v1), [PEARL: what players want from AI help](https://arxiv.org/pdf/2609.13718)
- Duolingo's Duo: [Duolingo's writing guide for Duo](https://design.duolingo.com/writing/duo), [The evolution of the Duolingo owl](https://developer.apple.com/news/?id=e2e1faj4)
- Onboarding: [Arcade's 2026 onboarding playbook](https://arcade.software/post/saas-onboarding-complete-playbook), [Userpilot on new-user onboarding](https://userpilot.com/blog/new-user-onboarding/), [Supademo on product-led onboarding](https://supademo.com/blog/product-led-onboarding)
- Competitors and Instagram's own tools: [SuperProfile Brand Collab (Oct 2026)](https://superprofile.bio/changelog/instagram-brand-collab-inbox-october-2026), [Instagram's DM tools for creators](https://www.socialsamosa.com/news-2/instagram-new-direct-messaging-management-tools-9773793), [ManyChat on managing the Instagram inbox](https://manychat.com/blog/how-to-manage-your-instagram-inbox/)
