# Today: screen audit and three directions (14 December 2026)

**Status:** audit and four mockups (three directions, then D combining them). Nothing here is built except the two fixes at the end. The user picks a direction (or a mix) before any of it is implemented.

**What was looked at:** the demo Today screen with every preview on, at desk 1440 × 900 (full page and the first screen), on a phone at 390 × 844, and in dark mode. Screenshots: [`current-desk.png`](2026-12-14-today/current-desk.png), [`current-phone.png`](2026-12-14-today/current-phone.png). Mockups: [`2026-12-14-today/`](2026-12-14-today/).

---

## 1. What Today is for

Today should answer two questions in the first screen, in this order:

1. **What should I do now?** The one or three things that move money tonight.
2. **How is my money doing?** Earned, possible and owed, against the goal.

Everything else on the screen is supporting material. It should either sit behind those two answers or move to Inbox and Deals.

## 2. What's wrong with it now

### 2.1 Hierarchy: everything weighs the same

- **The page is a long stack of look-alike white cards.** The desk page is 2,348px tall with ten sections, and 3,154px on a phone. Every section uses the same recipe: a 15px title, a grey sentence, a white card and hairline rows. Nothing tells the eye where to land after the greeting. This is most of why it reads as "basic".
- **There is almost no visualisation.** One thin bar and one ring are the only graphics on a page about money. Nothing shows a trend: no "vs last month", no shape of the month and no pace line.
- **The same facts repeat above the fold:**
  - ₹7.4L shows three times: in the summary, as the tile figure, and in the tile's breakdown total.
  - TeaLeaf's late payment is a brief row and also the Owed tile's footer.
  - The paused account is a brief row and also the sidebar dot.
- **The order differs between two lists.** The brief says "Reply to Tiffin Theory first". The list right under it starts with Monsoon Athletica, because it sorts by value, not urgency. Two lists, two orders.

### 2.2 Docky

- **He's a sticker, not the assistant.** Docky sits in the corner of the greeting card and does nothing. His words are a grey sentence that doesn't read as him speaking, and nothing on the page is visibly "his work": the drafts he wrote and the payments and posts he spotted are scattered across sections that don't mention him.
- **He looked sad on a good day.** A single signed-out account made him "concerned", with raised brows and a small downturned mouth, even with ₹7.4L waiting and the goal at 75%. This is fixed: see §5.
- **His face is mostly cropped on phones,** at 56px beside a three-line title.

### 2.3 The brief (the three rows under the greeting)

- **It opens like an error list.** The first row is red ("Replies are paused…"), with a red icon tile, then another red clock tile, then an amber bell.
- **It looks like a checklist but behaves like a list.** Nothing shows progress (0 of 3 done). Nothing rewards finishing either, although the hop-on-done motion exists.
- **Three button styles in one short column:** outlined, black and outlined. The rows all carry the same weight, so the button colour does all the ranking.

### 2.4 The three money tiles

- **Equal heights with unequal content.** The Owed tile's middle is empty, the Earned tile has a gap above its goal line, and the Possible tile is crowded with a bar and a three-line legend.
- **Mixed precision side by side:** ₹7.4L+, then ₹3,01,999, then ₹1.9L.
- **No time context.** "Earned in December" has no comparison and no shape. The goal ring (75%) and "on pace for ₹6.7L" are the most motivating facts on the page, and they're the smallest text in it.
- **On phones it's a sideways carousel** cut at 78%. Two of the three facts are off-screen.

### 2.5 The work lists (the main column)

- **The "Needs your reply" rows are inbox rows.** Each has three lines (name and value, preview, tags and creator) and is 93px tall, so five rows take 470px. On Today a single line would do: who, what they want, what it's worth, and the time left or "draft ready".
- **Seven section types follow,** many with a single item:
  - Looks agreed
  - Looks paid
  - New posts
  - Due this week
  - Follow-ups
  - Pitch again
  - Deals in progress (with the deals workspace off)

  Each gets a header, a description sentence and a card.
- **Eleven action styles in one column:** Record a deal (tinted), Mark paid (emerald), Not a payment (ghost), Yes it's live (outlined), Not this (ghost), Mark done (outlined), Brand approved (outlined), Draft a pitch (outlined), Not now (ghost), plus Reconnect and Remind above.
- **Time is buried.** "Due this week" (deliverables and go-lives) is the sixth section, though deadlines are what a creator plans a week around.

### 2.6 The right rail

- **The setup card takes the best spot on the screen** for a leftover onboarding step (5 of 6 done). Its ring is brand-orange.
- **The rail ends at about 980px while the main column runs to about 2,300px.** Below the first screen and a half, a third of the page width is empty.

### 2.7 Visual craft

- **Low contrast between layers.** White cards on a #F5F5F7 canvas with a faint ring look washed out. Nothing is colour-blocked, and nothing has depth except the greeting's faint gradient.
- **A narrow type scale.** A 28px title, then nearly everything is 13–15px. Only the tiles' 26px numbers break it.
- **Pastel icon tiles everywhere** (red, amber, violet, green), so colour stops carrying meaning.

### 2.8 Phone

- **The greeting and brief fill the whole first screen.** The money facts start at the fold in a carousel, the setup card follows, and "Needs your reply" starts two screens down.
- **The brief rows lose their buttons** (chevrons only). That's fine, but the whole row then reads as a link list, not a plan.

---

## 3. What to change: component by component

| Component | Keep, merge or cut | Change |
|---|---|---|
| Greeting card | **Merge** with the brief into one hero | Docky large and in a real mood, his words as speech, the date and time. One sentence that leads with progress ("75% of December's goal"), not with problems. |
| Brief rows | **Keep**, rebuilt as "Tonight's three" | Order by urgency, numbered, with a progress meter (0 of 3 done) and one button style. The most urgent item gets a countdown ring. Docky hops and the meter fills as each is done. |
| Money tiles | **Merge** into one money panel | Earned this month as the headline number, a month chart (cumulative earnings, a goal line and a dotted "on pace" projection), "vs last month", and a strip for Possible, Owed and Goal. One precision rule: compact (₹3.02L) everywhere except the headline. |
| Needs your reply | **Keep**, as single-line rows | Name, what they want, worth, and a status chip (Draft ready or 2h left), with filter chips (Biggest, Draft ready, Closing soon, Follow-ups). That absorbs the Follow-ups section. |
| Looks agreed, Looks paid, New posts, Comment leads, To check, Pitch again | **Merge** into "Docky noticed" | One card with compact items: a kind label, a title, one line of detail and one button. This finally shows what Docky did. |
| Due this week | **Promote** to a week card | A Mon–Sun strip with dots on days that have something due, then the next three events with their state (To do, With the brand, Overdue). |
| Setup card | **Shrink** | A slim line at the foot of "Docky noticed" until setup is done. |
| Deals in progress (deals workspace off) | **Cut** from Today | It lives on Deals and Revenue. Owed is in the money panel. |
| Section description sentences | **Cut** most | Keep them only where a label isn't self-explanatory. |
| Action buttons | **One system** | Primary (black) for the single most important action on the screen. Outlined for everything else. Tinted emerald only for recording money. Ghost only for "Not this" or "Not now". |

**Data notes for building it:**
- The month chart and "vs November" can come from the deals already loaded, from `paidAt` and amounts. No new API is needed.
- The week card reads the same `dueSoon` list as today, so it stays behind the `dealsWorkspace` flag.
- Comment leads, detection items and brand answers keep their own flags. Each item appears in "Docky noticed" only when its flag is on.

---

## 4. Three directions (mockups)

All three are built from the app's own tokens: Geist, the v4 radii and edges, the orange brand, emerald for money only, the tinted avatars, the Instagram glyph and a mail icon. They use Docky's real art (`/public/docky`, never redrawn) and the demo's data.

### A. Docky's brief: assistant-led ([`mockup-a-dockys-brief.png`](2026-12-14-today/mockup-a-dockys-brief.png))

- **Hero:** Docky waving, large, on a warm panel. His sentence leads with progress, with chips for drafts, comment leads and messages to check. Beside it is **"Tonight's three"**, a numbered plan with a 0-of-3 meter and a 34-minute countdown on the urgent reply.
- **Bento row:** the December money panel (chart, goal line, projection, and the Possible, Owed and Goal strip) beside **This week**, a day strip plus the next deadlines.
- **Lower row:** **Reply next** as single-line rows with filter chips, beside **Docky noticed** (looks agreed, looks paid, new post, comment leads, pitch again), with setup as a slim line.
- **Strength:** Docky becomes the product's voice and the plan is unmistakable.
- **Risk:** it's the tallest of the three (about 1,440px), and the hero relies on Docky's mood being right.

### B. Money cockpit: money-led ([`mockup-b-money-cockpit.png`](2026-12-14-today/mockup-b-money-cockpit.png))

- **Top line:** a compact greeting with Docky's head, plus **Share rate card** and **Record a deal** as page actions.
- **Dark hero:** earned this month in emerald, "38% more than November", the month chart, and a goal ring with "on pace for ₹6.7L, ₹98K to go".
- **Money pipeline strip:** Possible in DMs → Agreed, in progress → Waiting on payment → Paid this month, each with a bar.
- **Needs you table:** Who, What it's about, Worth, When and Next step. It mixes replies, payments, records and the reconnect, so there's one queue with one action column.
- **Right rail:** **Docky's notes** and **By creator** (waiting and possible per creator).
- **Strength:** the most "premium SaaS" (Mercury, Stripe) and the densest. Strongest for managers with a roster.
- **Risk:** Docky shrinks to a head. The dark hero is a new surface type in light mode that DESIGN.md would need to admit.

### C. Your evening: time-led ([`mockup-c-your-evening.png`](2026-12-14-today/mockup-c-your-evening.png))

- **Left panel:** Docky with a speech bubble ("one reply before 8:16 pm… then you're clear"), three compact money stats (a goal ring, a sparkline and the late chip) and four quick actions.
- **Timeline** in bands: **Now** (the urgent reply with its draft inline, Review & send, and the reconnect), **Tonight** (4 drafts as one stacked item, plus looks agreed and looks paid), **This week** (go-lives, sessions, follow-ups) and **Waiting** (TeaLeaf).
- A "2 of 9 done today" progress bar.
- **Strength:** the calmest and the clearest "what now". It reads like a plan, not a dashboard. The draft preview means many replies can be checked without leaving Today. Sending still opens the conversation's approval; nothing sends from here without a person.
- **Risk:** the money is a sidebar, so it's weaker for people who open DealDock to check earnings. A timeline needs good data on when things are due.

### D. Combined: the best of A, B and C ([`mockup-d-combined.png`](2026-12-14-today/mockup-d-combined.png))

Asked for after the first three. From top to bottom:

1. **Hero (from A, shorter):** Docky waving on the warm panel. His sentence leads with progress ("75% of December's goal… three things for tonight, one closes in 34 minutes"). **Share rate card** and **Record a deal** are the page actions (from B).
2. **Tonight's three (A), with the urgent item expanded (C):**
   - Item 1 is Tiffin Theory. It shows a countdown ring, its draft inline with "In your voice" and "Nothing sends without you", and Edit and Review & send.
   - Items 2 and 3 are single rows: Remind TeaLeaf and Reconnect @ira.wanders.
   - A 0-of-3 meter sits in the header.
3. **Dark money card (B), beside the plan:** earned in emerald, "38% vs Nov", the month chart with goal line and "on pace" projection, and a goal ring with "₹98K to go, 17 days left".
4. **The money pipeline strip (B):** Possible in DMs → Agreed, in progress → Waiting on payment → Paid this month.
5. **Reply next (A)** as single-line rows with filter chips, beside **This week (A)**: a day strip with dots, then the next three events.
6. **Docky noticed (A)** as a 3 × 2 grid of cards, each with one main action and, where it exists, its "Not this" or "Not now", then setup as a slim line.

Kept out on purpose:
- C's timeline bands. The plan plus This week already carry the time.
- C's left panel and B's table. They duplicate the plan and Reply next.
- B's By creator. It belongs on All creators.

It's about 1,660px tall on a desk, about the height of A plus the pipeline strip, and every block maps onto data the screen already loads. On phones it stacks:
1. the hero, with the actions in a row;
2. the plan;
3. the money card, with the chart full width;
4. the pipeline as a two-by-two grid;
5. Reply next;
6. This week;
7. Docky noticed, one card per row.

### My recommendation

**D**: it keeps Docky as the brand's centre (A), adds the premium money surface (B), and lets the most urgent reply be checked without leaving Today (C). The open question is whether DESIGN.md should admit one dark surface in light mode (§6).

---

## 4b. Round 2 (16 December): D refined

The user chose D. They asked for three things on top of it:
- every component redesigned too;
- "Docky noticed" made to feel like Docky's own work, done for this user alone and ready to apply, with a better place on the screen;
- the whole screen made great to use and to look at.

### Docky's finds (replaces "Docky noticed")

Every find answers the questions a creator would ask before trusting it:

| Question | On the card |
|---|---|
| Where did this come from? | A source line with its glyph: "@brightleaf.ayur · DM · 2h ago", "Bank SMS · @diya.moves", "Your reel · @diya.moves". |
| What exactly did it say? | The evidence, quoted, two lines at most. |
| Why does Docky think so? | One line, for example "Why: ₹66,080 matches your invoice". |
| How sure is he? | A three-bar meter labelled Sure or Likely. |
| What happens if I tap? | **"I prepared"**: the changes he has already set up. For Brightleaf: a new deal, ₹75,000 recorded as paid, and the reel due 20 Dec on your week. |
| Can I take it back? | After Apply, the card turns into a receipt with **Undo · 8s**, then folds away. |

The section is grouped and framed as his work:
- **Three groups:** **Ready to apply** (ledger changes: record a deal, mark paid, mark a post live), **Drafted for you** (comment replies and pitches, each still waiting for the person's send) and **Teach me** (messages he's unsure of).
- **The header:** "While you were away, I found 6 things", with "Only you see these".
- **The footer:** what he watched and when ("Watching @diya.moves, @rohan.cooks, @ira.wanders and your email · checked 2 min ago") and the promise: "Nothing changes until you apply, and every change can be undone."

Nothing here sends a message. Apply changes only the person's own ledger, by one tap per find. Drafts open their reviews and still need a send.

### Where it goes

**E1** ([`mockup-e1-d-refined.png`](2026-12-14-today/mockup-e1-d-refined.png)) keeps D's order, with Docky's finds moved up from the bottom to a full-width warm section straight after the plan and the money card:

1. hero;
2. plan + money;
3. Docky's finds;
4. pipeline strip;
5. Reply next + This week.

The finds come before the passive figures because they are one-tap wins. The hero's sentence also mentions them ("I found 6 things while you were away").

A second layout, E2, put the finds in a right-hand panel. The user rejected it on 16 December, and its image was removed.

---

## 4c. Round 3 (16 December): options per component, and E1 refined

The user liked E1 and the idea behind the finds, but not two of the designs:
- "Tonight's three" didn't look good;
- the "While you were away" section and its cards needed a better design, for both use and looks.

They asked for several options per component, researched rather than one take, plus a refined E1.

### The research behind the options

- **Approval cards** should show the exact change, the evidence, what Apply authorises, and Approve, Edit or Decline. Undo should be as prominent as Apply ([pixelmojo](https://www.pixelmojo.io/blogs/ax-design-ai-agents-ui-ux-of-human-approval), [CopilotKit governed actions](https://docs.copilotkit.ai/human-in-the-loop/governed-actions), [AI UX playground](https://aiuxplayground.com/guides/how-to-design-human-in-the-loop)).
- **Ramp** shows a found receipt next to its matched transaction, with Attach or Dismiss and an "Auto-verified" label when the amounts agree. Midday splits matches into sure, suggested and needs review ([Ramp camera-roll matching](https://support.ramp.com/auto-match-receipts-from-your-camera-roll), [Midday receipt matching](https://midday.ai/docs/receipt-matching)).
- **Daily planners** (Sunsama, Things) put one item in focus, keep a short capped list and use a check-off rhythm ([Sunsama](https://sunsama.com/blog/why-we-built-it-daily-task-list), [Akiflow on 1-3-5](https://akiflow.com/blog/best-1-3-5-to-do-list-apps)).
- **Stat cards** show the value, its change and its target, with a sparkline as a trend cue and nothing more ([SaaS UI on KPI cards](https://www.saasui.design/blog/saas-metric-kpi-card-ux-patterns), [Qlik on KPI card types](https://community.qlik.com/t5/Member-Articles/KPI-Cards-on-a-Dashboard-What-Types-Exist/ta-p/2543950)).

### The options sheet ([`components-options.png`](2026-12-14-today/components-options.png))

Nine components, three or four designs each, with pros and cons. The orange outline marks the option used in the refined E1.

| Component | Options | Used in E1 refined |
|---|---|---|
| Tonight's three | A focus card + up next · B checklist · C three cards in a row · D by deadline | A |
| A Docky find | A receipt · B match: found → will update · C Docky speaks · D compact rows | B |
| While you were away | A tray of three cards · B review queue · C one at a time | B |
| Greeting | A warm panel · B compact with speech bubble · C with key numbers | A |
| Reply row | A one line · B with draft preview · C tiles | A |
| Money | A dark chart card · B goal bar (light) · C three stat cards | A |
| Where the money is | A four cells with icons · B one proportional bar · C chevron steps | A |
| This week | A day strip + list · B week columns · C agenda by day | A |
| Status chips | A soft pills · B outlined with a dot · C text with an icon | A |

### E1 refined ([`mockup-e1-refined.png`](2026-12-14-today/mockup-e1-refined.png))

E1's order with the picks above.

**Tonight's three** is now a focus card:
- the urgent reply, with a large 34-minute ring, its draft and Review & send;
- an "Up next" pair of slim rows (Remind TeaLeaf, Reconnect @ira.wanders);
- a "1 of 3" marker.

**While you were away** is a review queue. Each find is one row, read left to right:
1. who it's from and what they said, with the source;
2. an arrow;
3. a green "Will update" box with the exact before and after (INV-0011 Sent → Paid, Owed to you ₹1.9L → ₹1.24L, December ₹3.02L → ₹3.68L);
4. how sure Docky is and why, then Not this and Apply.

Under the queue are three compact cards for "Drafted for you" (each still waits for a send) and "Teach me". The section ends with the watching line and the promise that nothing changes until you apply.

## 4d. Round 4 (16 December): E1 v3 ([`mockup-e1-v3.png`](2026-12-14-today/mockup-e1-v3.png))

The user's feedback, and what changed:

- **The red 34-minute ring felt alarming.** The focus card now has a calm time block: a clock icon, "34 min" and "left · closes 8:16 pm" on a soft warm tint. Red is kept for the last few minutes only (rule for building: under 10 minutes). The "Reconnect" up-next icon is grey rather than red too, so nothing on the plan shouts.
- **The chart could say more.** It keeps the dark card, the goal line and the pace projection, and adds a dashed marker at today's point for the **₹1.41L found today**, rising past the ₹4L goal line. The card's footer says "Confirm today's finds and you pass it: ₹4.43L". This ties the money card to Docky's finds.
- **The find rows were too long.** Each find is now a compact card, three side by side, keeping the before → after idea:
  - header: who, the source and when, and Sure or Likely;
  - two lines of evidence;
  - a "Will update" box laid out as label then value, for example "INV-0011: Sent → Paid", "Owed to you: ₹1.9L → ₹1.24L", "December: ₹3.02L → ₹3.68L";
  - a full-width Apply with "Not this" beside it;
  - a one-line reason.

  The post find's box is grey rather than green, because it moves no money.
- **The setup checklist was missing.** It's back as a small card under This week: a 5/6 ring, the one step left ("Get told when a big one arrives", Turn on), the optional "Tell Docky about you", and the finished steps as quiet ticks. It can be hidden.
- **Reply next** shows seven rows, with the two follow-ups due added, so the columns end at about the same height.

### Checked against today's screen

Everything Today shows in the demo now has a home in E1:

| On today's screen | In E1 |
|---|---|
| The brief | Tonight's three |
| Three money tiles | The money card and the pipeline strip |
| Setup | The setup card |
| To check, comment leads, pitch again | Docky's finds: Teach me and Drafted |
| Looks agreed, looks paid, new posts | Docky's finds: Ready |
| Needs your reply, follow-ups | Reply next and its filters, This week |
| Due this week | This week |

Sections that appear only when something is due are not in the demo right now: ready to invoice, a brand's answer on a draft, and usage rights ending or a results request. They become Docky's finds ("Invoice drafted for Pune Run Expo", "Kesar & Clay approved your draft") or This week entries ("Usage rights end Fri"), with the same card and the same Apply.

The phone layout of E1 is still to be drawn.

---

## 5. Fixed today (in the working tree)

- **Docky no longer looks sad on a good day.** `todayMood()` now shows "concerned" only when a broken connection is the only thing on the brief. The broken account still gets its red row and the Reconnect button (`lib/docky-brief.ts`, tests in `test/docky-brief.test.ts`, DESIGN.md §3.1).
- **The sidebar answers clicks at once.** The clicked item lit up only when the new page arrived. That took 210–370ms on a first visit on the dev server (much longer on a fresh compile) and about 70ms after. It now lights in 25–100ms, the same frame as the click plus the test's own overhead, and goes back to normal the moment the location changes. The same goes for the phone tab bar (`components/shell.tsx`, using Next's `Link onNavigate`). Some of the lag is dev-only: `next dev` compiles each page on its first visit and doesn't prefetch, while production builds prefetch the sidebar links. Inbox, Revenue and All creators also run 80–165ms render tasks in dev, which a production build roughly halves.

## 6. Decisions for the user

1. **Direction:** D, chosen on 16 December.
2. **Where Docky's finds go:** E1, full width after the plan (E2 rejected on 16 December). Which option per component, from the options sheet?
3. **Dark money card:** allow one dark money surface in light mode, or keep every card light?
4. **Inline draft:** show the urgent reply's draft on Today, with sending still opening the conversation's approval?
5. **"Apply all":** keep Apply one tap per find (as drawn), or add an "Apply the 3 ready ones" button? Each find can be undone either way.

## 7. Design guide (17 December)

The whole of Today is now designed sheet by sheet in [`2026-12-17-today-design-guide/`](2026-12-17-today-design-guide/README.md): eleven sheets covering every part, state, flow, the phone and tablet, and the foundations, with the audit, rules, motion, flags and build order in its README. It brings the Deals patterns to Today: the Docky finds card, the Next up row, one row per piece in This week, the Mark paid dialog with TDS and part payments, and the Deals words in the money strip. It also adds deal to-dos to Tonight and reads reminders from the invoice. It draws an answer to each open question in section 6: the money card stays dark, the urgent reply's draft is approved in place on Today, and finds are applied one at a time, with Undo. The guide's five decisions were settled as recommended the same day.

## Sources

- Slack's Today briefing, which keeps the briefing apart from the triage inbox: <https://slack.com/blog/news/today-daily-briefing>
- SaaSFrame on dashboard hierarchy (lead with one question, a work queue first, status before promotion): <https://www.saasframe.io/blog/saas-dashboard-design-examples>
- 925 Studios on progressive disclosure in 2026 dashboards: <https://925studios.co/blog/saas-dashboard-design-examples-2026>
- Mercury and Linear as references for a premium finance home and restraint: <https://adminlte.io/blog/saas-dashboard-design-examples/>
- Evil Martians on assistants that work before you ask, with authority staying with the user: <https://evilmartians.com/chronicles/dont-just-slap-on-a-chatbot-building-ai-that-works-before-you-ask>
- Mascot states mapped to app events (greeting, thinking, celebrating): <https://dev.to/mascotengine/your-saas-mascot-should-do-more-than-just-sit-there-38oe>
