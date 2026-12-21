# Inbox: audit and three directions (16 December 2026)

**Status:** direction chosen on 16 December (§6). The build spec is §7; nothing is built yet. All three designs sit inside the new frame (the dark labelled rail and the top search bar, agreed on 16 December). Screenshots of today's Inbox are in [`2026-12-16-inbox/`](2026-12-16-inbox/) (`current-*.png`).

## 1. What the Inbox is for

An inbox has two jobs:
- **Pick:** decide which conversation to answer next.
- **Answer it well:** with the right price, terms and tone, without leaving the screen.

Every part of the screen should serve one of those two.

## 2. What's wrong with it now

**The list column (372px)**
- **Five stacked rows of controls before the first conversation:**
  1. title + creator picker;
  2. "₹7.4L+ possible · 16 conversations";
  3. search;
  4. the All / Instagram / Email switch;
  5. the view tabs (Needs you, Follow-ups, Check, Comments) and the group label.

  The first conversation starts about 300px down, about one third of a laptop screen.
- **Rows are three lines and 93px tall:** name and value, preview, then labels and creator. "Brand deal" repeats on almost every row, and so does the creator's handle when one creator is selected.
- **Selection is a grey tint only.** The urgent row's red edge looks stronger than the selected row.
- **Search here and the new top-bar search would do the same job.**

**The conversation**
- **The header** shows who and which account, but not what the conversation is worth, its stage or its reply window. Those live in the right panel or the composer footer.
- **The composer fills half the pane** (about 400px). It has two inputs that both look like the place to type (the draft and "Tell Docky what to change"), and the arrow beside the second looks like a send button.
- **The reply window shows twice** (the panel and the composer footer). It's red even with 22 hours left on some threads.

**The right panel (280px)**
- **One long scroll mixing four things:** the sender's profile, the label, Docky's read (worth, quote, window, rate card, rule, what they want, what's missing, dates, watch out) and, for coaching, the stage control and Record a deal.
- **"Could be worth" repeats the list's value.**

**Phone**
- **The list:** the same five control rows fill most of the first screen.
- **A conversation:** the composer takes about 60% of the screen.

## 3. What others do (research)

- **[Front](https://front.com/blog/the-new-front-inbox)** rebuilt its inbox and moved the customer and deal details into the conversation itself (a compact header with tags and fields), because the separate integrations panel felt disconnected. It also made the views sidebar collapsible.
- **[Intercom](https://www.intercom.com/en/helpdesk/inbox)** keeps a right-hand sidebar for customer data that teams can arrange per role, plus a Copilot panel ([role-based sidebar templates](https://www.intercom.com/changes/en/147103-role-based-sidebar-templates)).
- **[Superhuman](https://help.superhuman.com/hc/en-us/articles/46005781623053-Guides)** is built around splits (filtered tabs such as VIP), keyboard triage (E done, R reply) and drafts written in your style ([Superhuman AI](https://blog.superhuman.com/the-next-superhuman-ai/)).
- **[SaaSFrame on inbox design](https://www.saasframe.io/md/blog/saas-inbox-design-examples):** a row should carry just enough to decide whether to open it, and queues work as navigation, so they stay visible.

## 4. Three directions

All three share these fixes:
- one header row (title, count and value, the creator picker, a channel filter button);
- views as tabs;
- two-line rows: name + time, preview + value + one status icon, and the creator's mini avatar only when "All creators" is on;
- selection as a white card with an orange edge;
- the reply window as a calm "22h to reply" pill in the conversation header;
- Record deal in the header;
- one compact composer: the draft, the rule Docky kept, tone chips, and one "Ask Docky to change something…" field, with Edit and Approve & send below;
- the top-bar search, scoped to "Search this inbox…" on the Inbox, replacing the list's own search.

### 1. Refined three panes ([`inbox-1-three-panes.png`](2026-12-16-inbox/inbox-1-three-panes.png))

The current layout, cleaned up. The right panel gets tabs (**Deal · Sender · History**), and the Deal tab is Docky's read reorganised:
- the worth;
- "They want" (✓);
- "Your reply asks" (○), each with a switch to include it in the draft;
- the rate-card match with "Quote anyway".

The strength is that nothing is far away. The cost is that the conversation stays narrow, and the panel is still a separate place to look.

### 2. Two panes, the deal card in the conversation ([`inbox-2-deal-card-in-conversation.png`](2026-12-16-inbox/inbox-2-deal-card-in-conversation.png))

No right panel. Docky's read becomes a collapsible card pinned under the conversation header, showing:
- Docky's read: worth;
- they want;
- your reply asks;
- the closest offer on your rate card, with Quote anyway.

Sender details open from the header. The conversation and composer get the full width, and the facts sit right above the reply they shape, which is what Front found works.

### 3. Splits, next step and keyboard ([`inbox-3-splits-and-next-step.png`](2026-12-16-inbox/inbox-3-splits-and-next-step.png))

Superhuman-style speed:
- **Splits across the top:** Big ones, Brand deals, Coaching, Follow-ups, Comments, Check, each with a count and, for Big ones, the money.
- **A "next step" chip on each row** from Docky: "Ask for the brief", "Send your rate", "Record the deal", "Reconnect first".
- **The composer header** says what Docky suggests ("ask for the brief").
- **A keyboard bar:** J/K next and previous, R review, E done, W waiting, D draft again, Ctrl ↵ send. Nothing sends without the person: Ctrl ↵ is the same approval as the button.

### Recommendation

Base it on **2**: more room to read and reply, and the deal facts where they're used. Add from **3** the next-step chips on rows and the keyboard bar. Keep **3**'s splits as an option for later, if the view tabs prove too few.

## 5. Decisions for the user

1. **Direction:** 1, 2 or 3, or 2 with 3's chips and keyboard bar (recommended)?
2. **"Your reply asks" switches:** a switch per missing fact that adds it to the draft's questions (drawn in 1). Keep it?
3. **Splits (3):** add them now, or keep the four view tabs?

## 6. Decided (16 December)

**Direction 2, plus 3's next-step chips.** Target mockup: [`inbox-chosen-2-with-next-steps.png`](2026-12-16-inbox/inbox-chosen-2-with-next-steps.png).

Not taken, for now:
- 3's splits: the view tabs stay;
- 3's keyboard bar: today's shortcuts keep working, but no bar is drawn;
- 1's right panel and its "add to the draft" switches.

## 7. Build spec

This sits inside the new frame ([`2026-12-16-frame-rail-and-top-bar.md`](2026-12-16-frame-rail-and-top-bar.md)). The frame's top bar owns Inbox search ("Search this inbox…", `?q=`), and the list loses its own search box. Everything below keeps today's behaviour and flags unless it says otherwise.

### The list

- **One header row:** "Inbox", then the count and the value ("16 need you · ₹7.4L+"), the creator picker (roster only) and a filter button.
  - The filter button holds the channel choice (only when both channels are in scope) and the Waiting and Closed views.
  - An active Waiting or Closed view shows as a removable chip under the tabs.
- **Tabs:** Needs you · Follow-ups · Check · Comments, each with its count. Comments shows only while `commentLeads` shows it, as now. The stage bar from Today's pipeline still replaces the tabs.
- **Rows** (the mockup's left column):
  - avatar with channel badge;
  - line 1: name, verified mark and unread dot, with the time at the right;
  - line 2: preview on one line, with the value at the right;
  - line 3: the next-step chip at the left, and at the right one status mark plus the creator's mini avatar (only when all creators are in scope).
- **Selected row:** a white card with an orange left edge. The other rows have no fill.
- **Next-step chip** (decided 16 December: rows carry what's missing, so chips can be specific, as in the mockup).
  - **One pure function in core** (for example `packages/core/src/next-step.ts`, exported from `@dealdock/core`, with unit tests): `nextStep(input) → NextStep | null`.
    - `NextStep` is a code from a closed union. The web owns the copy, so the API never sends display text.
    - The input is the row's fields plus two things:
      - the stored deal read's `missing` and `asks` and its rate-card `quote` (only while `dealRead` is on, and never for a likely scam), plus whether the rule "no prices in a first reply" holds the price back (`priceHoldBack`, already in core);
      - the latest draft's `missingFacts`: facts the draft needs from the creator, such as "your fee for a 90-minute team workshop".
  - **The first rule that matches wins:**
    1. the account isn't active → "Reconnect first" (worked out on the web from settings, since accounts aren't on the row);
    2. `scamReason` → "Check before replying" (danger);
    3. `dealSignal` → "Record the deal" (money);
    4. waiting in the review queue → "Check the label";
    5. an Instagram reply window that's closed and unreplied → "Reply from Instagram";
    6. unreplied and the read's `missing` isn't empty (the brief is incomplete, the same test `priceHoldBack` uses) → "Ask for the brief";
    7. unreplied, the draft's `missingFacts` names a price or fee → "Set your price"; any other missing fact → "Fill in the details";
    8. unreplied, a rate-card quote exists and isn't held back → "Send your rate";
    9. `draftReady` → "Review draft";
    10. `nudgeDue` → "Send a follow-up";
    11. `unreplied` → "Write a reply";
    12. otherwise, no chip.
  - **Contract:** `InboxRow` gains an optional `nextStep?: NextStep | null`.
    - The API's `GET /inbox` fills it from data it already stores: the stored deal-read extract, and the latest draft's context. Load them in the same query or one batched query, never one query per row.
    - The demo store fills it with the same core function from the demo data.
    - An older API that leaves the field out falls back to rules 1–5 and 9–12 on the web.
  - **The composer header** uses the same step in words: "Docky suggests: ask for the brief". With no step, it reads "Draft reply".
  - **Look:** the selected row's chip is brand-tinted; the others are grey.

### The conversation

- **Header:**
  - avatar, name and verified mark;
  - under it, "Instagram DM · as @handle · Sender details", where Sender details opens the existing "About this sender" sheet;
  - at the right: the reply-window pill, the coaching stage control (compact), Record deal, and the ⋯ menu.
- **Reply-window pill:**
  - calm and warm by default ("22h to reply");
  - danger only under 1 hour;
  - "Window closed" once closed;
  - absent for email.
- **Record deal:** the money variant when the conversation looks closed, hidden on a likely scam (as now).
- **The deal card** replaces both the right `DealPanel` column and the `DealBriefNote` under the header. It's pinned under the header, full width, and collapsible; the collapsed state is remembered per browser. It has four parts, and only the parts with data render:
  1. **Docky's read:** label, worth and the summary;
  2. **They want ✓:** the asks;
  3. **Your reply asks ○:** what's missing;
  4. **Closest on your rate card:** the quote, with "Quote anyway", using the existing quote-in-reply.
- **Deal card, other cases:**
  - Collapsed, it's one line: "Docky's read · Brand deal · could be worth ₹80K–₹1.5L".
  - With no brief, there's no card.
  - With an open agreed deal (`dealsWorkspace`), the card leads with its `DealChecklist`.
  - While `dealRead` is off, it uses the brief's asks, missing facts and estimate, as the panel does now.
  - The confidence link ("Looks like a brand deal") stays, small.
- **Composer:** one card.
  - **Header line:** "Docky suggests: …", from the row's next step (above). Without a step it reads "Draft reply". Then "In your voice", the rule Docky kept, and the Why-this-draft and Draft-again icons.
  - **The draft text.**
  - **One tools row:** tone chips, then the "Ask Docky to change something…" field. Nothing in this row may look like a send button.
  - **Footer:** "Nothing sends without you · 22h left to reply" on the left; Edit and Approve & send (with the Ctrl ↵ hint) on the right.
  - **Keep everything the composer does now:** the phone's slide to send, voice, invoice chip, the closed-window copy flow, the sending banner, the sent panel and the learned hint.
  - **Target height:** at most about 260px at 1440×900 with a two-line draft.

### Phone

- **List:** the first conversation starts within the top 200px of a 390×844 screen.
- **Conversation:**
  - a compact header;
  - the deal card collapsed to its one line;
  - the composer at most about 45% of the screen, with the draft clamped to three lines until it's focused.

### Must not change

- Nothing auto-sends: Ctrl ↵ and the button run the same approval, with the same checks.
- Every flag keeps gating its part.
- No new flag: this is a redesign of an existing screen.

## 8. After the build: audit fixes (16 December)

A review of the built Inbox and Today, on screenshots at 1440×900, 1536×730 and 390×844 and by using them, found these. Each is fixed; DESIGN.md describes the result.

**Inbox and the conversation**

- **Docky's read folded on most laptops.** The card started open only at 1280×800 or larger, so a 1536×730 window showed the one-line "Docky's read · Brand deal · could be worth ₹80K–₹1.5L", not the card decided above. Desks now start it open at every height (phones stay folded, as §7 says); the fold is remembered under a new key, so an earlier fold doesn't carry over.
- **The card quoted their message**, which sits right below it, and carried the "Looks like a brand deal" link to the sender details. Both are gone; the mockup had neither. Dates start with a capital ("The first week of next month").
- **Sender details opened from three places** (the header link, the ⋯ menu and the card's confidence link) into a full-height side panel. Now the sender's name, with a chevron, is the one way in, and it opens a small card under the name: who they are, how they found the creator, sales together, how sure DealDock is and what it could be worth.
- **Every sheet lagged on close.** A closed sheet had no exit styles, so it stayed fully visible for the transition's 340 ms and then vanished. Sheets now slide or fade out as they close (`globals.css`, `.dd-sheet`).
- **Why this draft was in the ⋯ menu and the composer's header.** It is now one link at the end of the "Docky put in" line, which already says what the draft drew on.
- **"Kept your rule" and "1 rule from Your voice"** said the same thing twice. The "Docky put in" line no longer counts the kept rule; any others count as "more".
- **Two "add my price" controls.** When the deal card offers the creator's price (Quote anyway / Use in reply), "Add my rate" moves from the tools row into More.
- **The reply window said three times** (header pill, the phone's line under the name, the footer) and still said "34m to reply" after the reply was sent. The footer now reads "Nothing sends without you", and the pill shows only while there's something to send.
- **"Inbox" twice** (the top bar and the list's header, 60px apart on desks). On desks the list leads with "16 need you · ₹7.4L+".
- **Phone composer:** a sliver of a fourth draft line showed faintly under "Docky put in". It now clamps to exactly three lines, fading the third only when the draft goes on.

**Today**

- **A gap in the Tonight card.** Beside the money card it stretched to the same height, and when the plan wasn't led by a reply with a draft, the "Up next" rows were pushed to the bottom with blank space in between. Up next now follows the focus directly; the plan holds three things when a reply leads and up to five otherwise (follow-ups due and the next late payments join it); fewer than that leaves a warm "That's everything for tonight" panel, and nothing at all centres Docky's calm line. A reply with no draft yet shows their message in the same block, so the card keeps its shape.
- **Reply next didn't match the Inbox.** Its rows had their own pills ("2h left", "Draft ready", "Follow-up due") and a red edge. They are now built from the Inbox row's parts (Docky's next step, the one status mark, the new-message dot), with "N more in your inbox" at the foot.
- **Two different "5 drafts".** Docky's finds said "5 drafts waiting for your send" (comment replies and a pitch) next to Reply next's "Review 5 drafts" (conversation drafts). The finds now name theirs: "4 comment replies and 1 pitch".

## 9. Today, second pass (16 December)

The user looked at Today at 127.0.0.1:3100 and listed five things. Each is fixed or explained; DESIGN.md describes the result.

- **Docky's read still one line, no calendar, a "new section".** That browser had every preview off: previews are kept in localStorage, which is per address, and 127.0.0.1:3100 was new to it. With `dealRead` off the Inbox shows the older one-line read; with `dealsWorkspace` off Today shows Deals in progress instead of This week (the calendar), and the rail has no Deals. Nothing was removed. The demo line now says "Previews off · Turn all on" on desks while any preview is off, and Settings › Previews has Turn all on. Whether the demo should start with all previews on is the user's call: AGENTS.md says demo mode uses the registry defaults, and the demo tests rely on that.
- **"11 things I found" on Today, 1 on the rail.** The rail counted only the finds ready to apply; the heading counts those plus comment leads, renewals and messages to check. Both now use `findsTotal()`, and the frame test checks they match.
- **"Tonight · 1 of 3" with dots.** It read as a slider. The header is now "Tonight" with a count pill and "Nothing sends without you".
- **Reply next didn't line up.** Each row had its own widths, so chips and amounts wandered. The list is a subgrid with shared columns; the creator shows as a small avatar, and a status mark that repeats the next step ("Draft" by Review draft, "Looks closed" by Record the deal) is left out, in the Inbox too.
- **Tonight's buttons left the page.** They now act in the card: Approve & send (with Edit in place and the usual undo), Remind (drafts the reminder, or copies it for Instagram when the reply window has closed, with Mark paid beside it), Follow up one at a time, Reconnect straight to Instagram's sign-in, and Check sorted in place. Sending still needs a person to press send on a specific draft, through the same API route.

## 10. The design guide (17 December)

The Inbox now has a full design guide, the same kind as Deals and Today: [`2026-12-17-inbox-design-guide/`](2026-12-17-inbox-design-guide/README.md). It has twelve sheets covering every part, state, banner and flow, the phone, and the rules under them. It is the reference to build from, and it replaces section 7 wherever the two differ. What changes from the built Inbox:

- **Docky's read is no longer pinned.** It sits under the message it reads, with at most 3 items per column, and folds to one line after your reply. On a 1366 × 768 laptop it measured up to 262 px pinned; now it's 149 px full, about 210 px at most, and 41 px folded. It scrolls with the conversation. Only a recorded deal pins anything: a 44 px deal strip in Deals' stages.
- **One deal strip, one Record button, one banner at a time.** Five banners come in a fixed order: looks paid, paid through your link, sounds like a yes, reads like an approval, quiet for N days. Their buttons say the amount.
- **A closed reply window is said once,** in the header. The composer offers Copy and open Instagram, then I sent it in Instagram.
- **Time left:** grey over 6 h, warm at 6 h or less, red only in the last hour, everywhere.
- **Comments open in the reading pane.** Comments past 7 days fold into one line. Phones use the same Approve & send privately button.
- **Check sorts one card at a time.** It has fixed number keys, and Z undoes, as everywhere else.
- **No auto-advance after a send.** New messages wait behind "N new · Show" with a 60 s refresh.
- **Phone:** bottom sheets in place of popovers, Record a deal full screen, long-press menus, no swipe actions.

The guide's README lists the data the design needs that doesn't exist yet, the flags, a four-phase build order and ten decisions taken as recommended.
