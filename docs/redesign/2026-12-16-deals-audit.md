# Deals: audit, research and three directions (16 December 2026)

The user asked for the same treatment the Inbox got: research what the deal space should show, what to remove or update, which components need a new design, and three mockups. Nothing here is built yet. The screens audited are the demo with every preview on (`dealsWorkspace`, `brandReview`, `postDetection` and `paymentDetection` included), at 1440×900 and 390×844.

Current screens: [`current-deals.png`](2026-12-16-deals/current-deals.png) (the list) and [`current-deal.png`](2026-12-16-deals/current-deal.png) (Pune Run Expo).

## 1. What the deal space is for

Once a conversation turns into a deal, the creator (or their manager) needs to know three things: what they still have to make and by when, whether the brand has signed off, and when the money arrives. Deals is where they see that for every deal at once, and where one deal holds everything agreed: deliverables, brief, terms, invoices.

## 2. What's wrong with it now

**The list**

1. A large "Deals" title repeats the top bar's crumb.
2. A page search box repeats the top bar's search, which already finds deals.
3. Nothing at the top says what's owed, what's late or what came in.
4. "Talking" lists four Inbox conversations again, in the older row (no next-step chip, "Looks closed" where the Inbox now says "Record the deal").
5. Names don't match: "@tealeaf.co" here, "TeaLeaf" on Today.
6. Actions don't match: This week rows have Mark done or Brand approved, stage rows have none, and the late payment has no Remind.
7. No calendar or timeline, though the dates are the point.

**The deal page**

8. Three ways back: the crumb, "← Deals" and the list.
9. Two Mark paid buttons: Docky's payment find ("₹66,080 from Pune Run Expo looks paid") and "Mark invoice paid".
10. Nothing says where the deal is: no stage tracker.
11. A late deal offers no Remind.
12. "Before you post" (eight boxes) stays under the deliverables even when everything is live.
13. No record of what happened when.
14. Usage rights and exclusivity aren't shown anywhere.

## 3. What others do (research)

Searched 16 December 2026.

- **Stages from talking to paid.** Creator deal apps (Follyo, PitchToPaid, Creator Deal Desk, SponsorTrack and others) track a deal from negotiation through delivery to payment, with deliverable deadlines, invoices made from the deal, client approval portals, usage-rights tracking and overdue-invoice follow-ups. Sources: [Creator Deal Desk](https://www.producthunt.com/products/creator-deal-desk), [Follyo](https://apps.apple.com/us/app/follyo-creator-workspace/id6751846910), [PitchToPaid](https://www.producthunt.com/p/pitchtopaid), [Taskade's sponsorship CRM](https://www.taskade.com/automate/youtube/youtube-sponsorship-crm).
- **Payment to-dos and money on its way.** Passionfroot gives each collaboration a status, lists payment to-dos such as sending a reminder about an invoice, and has a payments view. Sources: [payments](https://help.passionfroot.me/en/articles/11564063-payments), [the collaboration flow](https://help.passionfroot.me/creators/the-basics/the-collaboration-flow).
- **A stage tracker and a timeline on the deal.** Pipedrive's deal view has a progress bar with time in each stage, a summary sidebar and a changelog. HubSpot ships a stage tracker component. Sources: [Pipedrive deal detail view](https://support.pipedrive.com/en/article/deal-detail-view), [HubSpot CRM stage tracker](https://developers.hubspot.com/beta-docs/reference/ui-components/crm-data-components/crm-stage-tracker).

What that means for DealDock: show where each deal is for the work and for the money, put the dates where they can be seen ahead, make chasing a payment one press, and keep terms (usage rights, exclusivity) and history on the deal.

## 4. Three directions

**Turned down on 17 December**: these three share one set of components (the same cards, chips, dot tracker and money bar) and differ only in where things sit. See §8 for D, E and F.

Each option has two PNGs: the list, and the same option with a deal opened (Pune Run Expo, the demo deal with the most going on), so every data point today's deal page shows can be seen in place. Each PNG has the option's idea, pros and cons above the screen.

What an opened deal shows in every option (nothing on today's page is dropped): who it's with, what, the creator, the type and how it was agreed; fee, received and what's due; where it is for the work and the money; Docky's next step; each deliverable with its stage, dates (draft to the brand, goes live, due) and revisions; the brand's approval (the open link, and earlier rounds with the changes they asked for); the post Docky spotted, with why it matches; Before you post (the brief's asks and the ASCI disclosure items); posts and results per deliverable; the money (total with GST, each invoice with Preview, PDF and Void, Docky's payment find with the one Mark paid, TDS, what reached the bank and what counts as revenue); terms (usage rights, exclusivity, revisions, advance, payment days, bill to) and notes; activity; and the ⋯ menu (Preview invoice, Download PDF, Posts and results, Edit deal, Void invoice, Cancel deal, Delete deal).

### A. Pipeline board ([`deals-a-board.png`](2026-12-16-deals/deals-a-board.png), opened: [`deals-a-board-opened.png`](2026-12-16-deals/deals-a-board-opened.png))

One column per stage (Talking, To make, With the brand, Live, Waiting for payment, Paid in December), each with what it adds up to, and one next action per card. A deal opens in a 660px side sheet over the dimmed board: one column, chips that jump to a section, arrows to step to the next card and a button to open it as a full page. Cards drag between stages, and money stages ask before they move.

- Pros: the whole pipeline in one look; money per stage; familiar from Pipedrive and Trello.
- Cons: six columns are narrow at 1440px and need a stage switcher on a phone; dates live only on cards; Talking repeats the Inbox; dragging can change a money stage by accident.

### B. Money strip, aligned list and a calendar ([`deals-b-list-and-calendar.png`](2026-12-16-deals/deals-b-list-and-calendar.png), opened: [`deals-b-list-opened.png`](2026-12-16-deals/deals-b-list-opened.png))

Four money tiles (active, being made, waiting for payment, paid in December), then one list in aligned columns grouped by what's next (money to chase, being made, paid this month), with a month calendar, the coming dates and Docky's money finds on the right. Talking shrinks to one line that opens the Inbox. A row opens the deal as its own page: a stage bar across the top (the work with days in each stage, as Pipedrive shows it, then the money), the work on the left with the checklist in two columns and the results table at full width, and money, terms and activity on the right.

- Pros: money first; columns line up like the Inbox and Reply next; the calendar brings back the week; closest to today's page, so the cheapest to build.
- Cons: the deal itself is still a separate page; the calendar takes 340px; money shows twice, so tiles and rows must always agree.

### C. Split desk, like the Inbox ([`deals-c-split-desk.png`](2026-12-16-deals/deals-c-split-desk.png), opened in full: [`deals-c-split-desk-opened.png`](2026-12-16-deals/deals-c-split-desk-opened.png)), recommended

The Inbox's two panes for deals. The list on the left is grouped by what needs you (Needs you, Being made, Paid this month), with a small money strip, Active / Paid / All, a Calendar toggle and one line for Talking that opens the Inbox. Rows use the Inbox row's parts: brand name first, one next step ("Send a reminder", "Get the reels approved", "Do the session"), one status mark ("6 days late", "Live Sat"). The deal on the right has:

- a two-line tracker: the work (Agreed, then the deliverable stages To make, With the brand, Ready to post, Live) and the money (Advance paid, Balance invoiced, Looks paid, Paid), with dates;
- Docky's one next step with its buttons ("Copy approval link", "They approved it");
- deliverables with their dates and revisions, the brand's approval and the post Docky spotted inside the deliverable they belong to, and Before you post folded into it (open in the second PNG);
- posts and results per deliverable;
- one money card: total with GST, paid and invoiced as a bar, the invoices, and Docky's payment find inside the invoice it would settle, with the only Mark paid;
- terms (usage rights, exclusivity, revisions, payment, bill to), with "Not agreed · ask them" where a term is missing;
- activity: what happened and when, Docky's finds included.

- Pros: no page hops; the tracker answers "where is this?" for the work and the money; one Mark paid; terms and history finally visible.
- Cons: fewer deals show at once than on a board; a phone needs list → deal → back, like the Inbox; the biggest build of the three.

**Recommendation: C.** It's the same desk the Inbox now uses, so the app has one way of working; it fixes all 14 findings; and B's calendar can come in as its Calendar toggle.

## 5. Component changes ([`deals-component-changes.png`](2026-12-16-deals/deals-component-changes.png))

The sheet shows each as today's screen beside its replacement. Most also apply to A and B.

| Change | What | Findings |
|---|---|---|
| Cut | The big title and the page search; a money strip takes their place | 1, 2, 3 |
| Cut | Talking as a second inbox; one line with the count, the range and Record the deal, opening the Inbox | 4 |
| Change | The deal row: brand name, one next step, one status mark, built from the Inbox row's parts; Send a reminder drafts in place as Tonight does | 5, 6, 11 |
| Change | One Mark paid: Docky's payment find moves inside the invoice it would settle | 9 |
| New | The work and money tracker | 10 |
| Change | Before you post folds into the deliverable it's for and goes once everything is live | 12 |
| Cut | "← Deals": the crumb and the list are the ways back | 8 |
| New | Terms (usage rights, exclusivity) and activity | 13, 14 |

Kept as they are: brand approval links (no login for the brand), Docky's post and payment finds (now placed inside the deal), invoices with PDF download and TDS, and the creator picker for roster managers.

## 6. Rules any direction keeps

- Nothing auto-sends. Send a reminder writes a draft; it goes only when a person approves that draft through the API send route, with the usual undo. A closed Instagram window means Copy and open Instagram.
- Mark paid, "They approved it" and stage changes stay a person's decision, each with its own confirmation where money moves.
- `dealsWorkspace` keeps gating the Deals tab and deliverables; `brandReview`, `postDetection`, `paymentDetection` and `invoices` keep gating their parts. With a flag off its part is hidden, not empty.
- Money stays in integer minor units; emerald only for money, red only for what's genuinely late.

## 7. Decisions for the user

1. Which direction: A, B or C (recommended)?
2. Should Talking stay on Deals as one line that opens the Inbox (recommended), or go entirely?
3. Should Deals have its own calendar (C's toggle, or B's side column), or is Today's This week enough?

## 8. Round two (17 December): D, E and F

The user turned down A, B and C because their opened pages used the same components in different places. D, E and F each have their own components, on the list and on the opened deal. Each option has two PNGs (the list, and Pune Run Expo opened) showing every data point listed in §4. A third sheet puts the same seven parts side by side: [`deals-def-parts.png`](2026-12-17-deals-v2/deals-def-parts.png). The ⋯ menu is drawn open in D. E and F have the same button and the same items. Dates follow the demo data as of 16 December, so the today line sits on Wed 16.

### D. Sheet ([`deals-d-sheet.png`](2026-12-17-deals-v2/deals-d-sheet.png), opened: [`deals-d-sheet-opened.png`](2026-12-17-deals-v2/deals-d-sheet-opened.png))

**The list** is a flat table, in the style of Airtable and Notion:
- rows grouped by what needs you, with a sum on every group and a footer total;
- square stage tags, a segment per deliverable, a date column and one next step per row;
- Talking as a collapsed group that opens the Inbox;
- Calendar as another view of the same rows.

**The opened deal** is a record page:
- Docky's next step as a callout under the title;
- properties showing where the deal is (the work and the money as a path of stages), the deal itself and the terms; terms with no value read "Not agreed";
- inline tables for deliverables (approval rounds nested under the reels), results and invoices;
- plain to-dos for Before you post;
- a log that reads like comments;
- Docky's finds as suggestions in the margin, each with Accept and Dismiss and a dashed line to the row it would change.

- Pros: the most deals per screen, and they sort, filter and group; every group shows its sum; suits a roster manager; Docky's finds never cover the deal.
- Cons: reads like an admin tool; a phone needs stacked cards; urgent things look quiet; the record runs past two screens.

### E. Timeline ([`deals-e-timeline.png`](2026-12-17-deals-v2/deals-e-timeline.png), opened: [`deals-e-timeline-opened.png`](2026-12-17-deals-v2/deals-e-timeline-opened.png)), recommended

**The list** puts each deal in a lane on a five-week calendar axis:
- a work bar, grey while it's being made and violet while the brand reviews it, with diamonds for drafts and dots for go-live;
- a thin money line from the invoice to a coin on its due date, hatched once it's late, with Draft a reminder at its end;
- a today line across every lane;
- a Money coming in lane that sizes each payment by its amount.

**The opened deal** reads as a journey:
- a strip of the deal's own lanes: the session, the reels with their changes round, and the money;
- every event down a dated spine, with invoices as attachments and Riya's changes as a speech bubble;
- a Today band holding Docky's next step and both finds;
- the dates ahead as hollow nodes, with Before you post hanging on go-live day;
- beside the spine: the money as a receipt (₹94,400 down to ₹24,000 of revenue), What was agreed (with "Not agreed" terms) and the results.

- Pros: the dates become the layout, which brings back the week view the user missed on Today; "what happened and what's next" in one read; Docky's finds and the next step sit in one place.
- Cons: on a phone the list needs to become an agenda; Talking has no dates to sit on; the strip and the story both show dates, so they must always agree.

### F. Tiles ([`deals-f-tiles.png`](2026-12-17-deals-v2/deals-f-tiles.png), opened: [`deals-f-tiles-opened.png`](2026-12-17-deals-v2/deals-f-tiles-opened.png))

**The list** is a dashboard:
- number tiles at the top, and pill filters;
- a tile per deal, with two rings (the work outside, the money inside), a countdown capsule, Docky's finds as a strip and one full-width button.

**The opened deal** is a bento of tiles:
- a hero with big rings and capsule steppers;
- Docky's next step in its own tile, and countdown tiles for the four dates ahead;
- deliverables with thumbnails;
- the brand's approval as a chat, and the spotted post as a preview;
- the money as a donut, and invoices as paper with PAID and ISSUED stamps, answered from the bank message;
- the brief as chips to tap;
- results, terms and activity as tiles.

- Pros: the warmest of the three; works on a phone without changes; one obvious button per deal; each kind of data gets a shape that suits it.
- Cons: three deals per row; rings show progress, not dates; the most new components to design and build; busy once everything is filled in.

**Recommendation: E.** Deadlines, go-live days and due dates are what this space is about, and E makes them the layout. Its Today band keeps Docky's finds and the next step together. D's table could come later as a Table view for roster managers, and F's countdown tiles and approval chat could suit E's phone layout.

All three keep the rules in §6:
- Draft a reminder only writes a draft.
- Each page has one Mark paid.
- Flags still gate their parts.
- Emerald is for money only.
- Late items are amber; red is only for destructive actions such as Void, Cancel and Delete.

### Decisions for the user

1. Which option: D, E (recommended) or F? Or a mix, such as E's list with F's opened deal?
2. On a phone, E's list would become an agenda, with one date per row. Is that acceptable?
3. Should the Money coming in lane stay, or should money show only on each deal's own line?

## 9. Round three (17 December): G and H, the best of all six

The user asked for one or two designs built from the best parts of A to F, each with its home (the list) and an opened deal. G and H take the same best parts but build them in two different styles: G with lines (tables, lanes, a receipt), H with cards (tiles, rings, chips, chat). Dates follow the demo data as of 16 December. Both keep the rules in §6, and each page still has one Mark paid.

### G. Plan ([`deals-g-plan.png`](2026-12-17-deals-v3/deals-g-plan.png), opened: [`deals-g-plan-opened.png`](2026-12-17-deals-v3/deals-g-plan-opened.png)), recommended

**The list** is one table that is also a calendar:
- the four money figures in a metric bar (from B and F);
- Docky noticed as a strip you can act on, with Mark paid and Yes, it's live (from B);
- rows grouped by what needs you, with a sum on every group and a footer (from D and B);
- each row runs into lanes on a four-week axis, under a Money coming in lane (from E);
- a stage tag and one next step in their own column, so buttons never cover the dates (from C and F);
- Plan, Board and Table as views (from A and D); Talking as one line that opens the Inbox.

**The opened deal** is a record you read top to bottom:
- a two-line tracker for the work and the money, with countdowns on the dates ahead (from C and F);
- Docky's next step as a banner (from B);
- deliverables as a table with approval rounds nested and Riya's changes as a bubble (from D and E);
- each find sits where it changes something: the post under the reels, the bank message inside the money (from B, C and D);
- Before you post as a checklist, results as a table, and a dated story with Today marked (from E and D);
- on the right, the money as a receipt (from E) and What was agreed, with Docky's suggestion under the missing usage rights (from E and D).

- Pros: read by row (what to do) or by column (what happens Saturday); finds sit next to what they change; tables line up dates, rounds and amounts.
- Cons: the widest list of all, so a phone shows the table part plus a week agenda; plainer than the tiles; a long page for deals with many deliverables.

### H. Week board ([`deals-h-week-board.png`](2026-12-17-deals-v3/deals-h-week-board.png), opened: [`deals-h-week-board-opened.png`](2026-12-17-deals-v3/deals-h-week-board-opened.png))

**The list** puts this week first:
- big-number tiles (from F);
- B's calendar reborn as a This week board: one column per day across every deal, with Saturday's two things flagged and later dates in a short list (from B and E);
- pill filters (from F);
- a card per deal: the money as a bar of paid, invoiced and late (from B and C), the work as a capsule stepper, a countdown, Docky's finds and one big button (from F);
- paid deals as stamped tiles, Talking as a card and Record a deal (from F, C and A).

**The opened deal** is a dashboard of tiles:
- a hero with rings and capsule steppers, with dates and countdowns under every step (from F and C);
- Docky's next step in its own tile, which also points to the two finds (from F);
- the deal's own date strip, full width (from E);
- the reels with the brand's approval as a chat, beside the session and the spotted post (from F);
- money as a donut, paper invoices with stamps and the bank message answered in a bubble (from F);
- What was agreed as a list (from E), the brief as chips, results as tiles and a two-column activity log (from F, B and C).

- Pros: "what's on this week" answers itself; cards and tiles stack on a phone with no rework; the warmest look, closest to Docky's tone.
- Cons: dates show twice (the week and each card's countdown); three cards per row; the most new components to build.

**Recommendation: G.** It keeps the dates as the layout, which E did best, and fixes what E got wrong: buttons no longer sit on top of the lanes, money has a group sum, and each of Docky's finds sits next to the thing it changes. H is the better choice if the app should feel warm and phone-first, rather than a desk for managing many deals.

### Decisions for the user

1. G (recommended) or H? Or a mix, such as G's list with H's opened deal?
2. On G's list, should a deal's next step stay in its own column, or sit on its lane at the today line as in E?
3. On H's list, is seven days enough for the week board, or should it scroll to next week?

## 10. The final design (17 December)

The user found G odd to look at and asked for one final design, informed by research into how this kind of screen should work. The final has three images: [`deals-final.png`](2026-12-17-deals-final/deals-final.png) (Deals), [`deals-final-opened.png`](2026-12-17-deals-final/deals-final-opened.png) (Pune Run Expo opened) and [`deals-final-phone.png`](2026-12-17-deals-final/deals-final-phone.png) (both on a phone). It replaces A to H.

### What the research said

- **Show what needs attention first, with everything else one click away.** A dashboard should answer "what needs me next", not list everything. Calm colours go on items that are fine, and only real problems should be hard to miss. ([DEV: the dashboard should show what needs attention](https://dev.to/miran969/the-dashboard-should-show-what-needs-attention-not-everything-545p), [SaaSUI](https://www.saasui.design/blog/best-saas-dashboard-examples))
- **Deals are compared on the same few fields, so they belong in a list, not cards.** NN/g found lists easier to scan and compare than cards, because every value sits in the same place. Cards suit mixed summaries. ([NN/g, cards](https://www.nngroup.com/articles/cards-component/), [NN/g, card vs list view](https://www.nngroup.com/videos/card-view-vs-list-view/))
- **Avoid Gantt charts for non-experts.** Stakeholders often misread them. A dated list or agenda is the usual alternative, with a calendar as a separate view. This is why G's lanes looked wrong. ([Tensix](https://tensix.com/gantt-charts-whats-the-alternative/), [ProjectManager](https://www.projectmanager.com/blog/5-alternatives-to-gantt-charts))
- **Deal pages in CRMs have settled on the same shape:**
  - who and what at the top, with the main actions;
  - a few highlights;
  - a stage progress bar;
  - the work and activity in the main column;
  - a side panel of facts.

  ([Pipedrive deal detail view](https://support.pipedrive.com/en/article/deal-detail-view), [Attio record pages](https://attio.com/help/reference/managing-your-data/records/configure-record-pages), [Attio's 2026 redesign](https://attio.com/changelog/2026/record-page-redesign), [Eleken on CRM UX](https://www.eleken.co/blog-posts/crm-ux-design))
- **Creator deal tools share a model:**
  - stages from negotiating to paid;
  - deliverables with due dates;
  - invoices tied to the deal;
  - reminders before payments are due;
  - earnings, pipeline and deadlines in one view.

  ([Follyo](https://apps.apple.com/us/app/follyo-creator-workspace/id6751846910), [Brandea](https://www.producthunt.com/posts/brandea), [Sponsorship Manager](https://www.producthunt.com/p/sponsorship-manager), [HoneyBook projects](https://help.honeybook.com/en/articles/11648189-navigate-a-project))

### The Deals page

1. **Header and figures.** The page header holds the creator picker and Record a deal. Under it sit four small figures: owed, being made, paid this month, and Talking.
2. **Needs you.** One list, with one button per row and Docky's finds marked. It has five items:
   - TeaLeaf's late payment;
   - the reels nobody has approved;
   - ₹66,080 that looks paid;
   - the spotted post;
   - the Founders Circle's advance invoice.
3. **Coming up.** A plain agenda of the next 14 days. Saturday shows both the Expo reels and the Founders session. It links to the calendar.
4. **All deals.** One list with fixed columns: deal, stage, deliverables, next date, money, and next step.
   - Rows are grouped as Active and Paid, each with its sum.
   - Talking is one line that opens the Inbox.
   - List, Board and Calendar are views of the same deals.

### The opened deal

1. **Header.** The brand, the deal, its stage, the creator, the type and when it was agreed. On the right: the pager, Edit deal and the ⋯ menu.
2. **Five highlights.** The fee, what was received, what's owed, when the reels go live, and the brand approval round.
3. **Main column:**
   - the two-line tracker for the work and the money;
   - Needs you on this deal, using the same list as the Deals page: Docky's next step first, then the bank message and the post with their evidence;
   - deliverables, with the approval thread (both rounds, and Riya's change as a bubble) under the reels;
   - Before you post;
   - posts and results;
   - activity, and Add a note.
4. **Side panel:**
   - money: the total, a bar of paid and invoiced, the two invoices with Preview, PDF and Void, then the bank, TDS and revenue lines;
   - What was agreed, with the three terms that weren't agreed and a question to copy;
   - details: the creator, the type, when it was agreed, the bill-to and the note.
5. **On a phone:**
   - the rail becomes the tab bar;
   - the figures scroll sideways;
   - each deal is one row;
   - the highlights become a 2×2 grid;
   - buttons sit under their sentence;
   - Before you post opens as a sheet.

It keeps the rules in §6:
- Draft a reminder only writes a draft.
- Each page has one Mark paid.
- Flags still gate their parts.
- Emerald is for money only.
- Late items are amber, and red is only for Void.

### Decisions for the user

1. Is this the design to build?
2. Should Needs you on Deals show every item, or the top three with "2 more" (as on the phone)?

## 11. Final v2 (17 December): built for creators

The user kept §10's architecture and asked for a second pass:
- Think about what creators need to see, and what they'd find appealing.
- Bring in H's posts-and-results card.
- Redesign the checklist.
- Never merge two reels that have different timelines.
- Give Docky a section that stays quiet with 3–4 finds.
- Draw every view, including Board and Calendar.

The images are in [`2026-12-17-deals-final-v2/`](2026-12-17-deals-final-v2/):

| Image | What it shows |
|---|---|
| [`deals-v2-list.png`](2026-12-17-deals-final-v2/deals-v2-list.png) | Deals, list view |
| [`deals-v2-board.png`](2026-12-17-deals-final-v2/deals-v2-board.png) | Board view |
| [`deals-v2-calendar.png`](2026-12-17-deals-final-v2/deals-v2-calendar.png) | Calendar view, with a day open |
| [`deals-v2-opened.png`](2026-12-17-deals-final-v2/deals-v2-opened.png) | Pune Run Expo opened |
| [`deals-v2-parts.png`](2026-12-17-deals-final-v2/deals-v2-parts.png) | Every part, in every state |
| [`deals-v2-phone.png`](2026-12-17-deals-final-v2/deals-v2-phone.png) | Four phone screens |

### What the research says

**How brands and creators work together**

- **Workflow.** The brief comes first, then a draft. The brand reviews it and either asks for changes or approves. The piece goes live on an agreed date, and the brand gets the results.
- **Each deliverable has its own dates.** Brand-side tools review per deliverable. They track status and version labels, and send a draft back with "Needs work" until it's resubmitted. ([Later](https://help-influence.later.com/hc/en-us/articles/20462392094871-Review-Creator-Drafts), [Sprout Social](https://influencersupport.sproutsocial.com/hc/en-us/articles/38402282278925-Influencer-Marketing-How-do-I-use-Content-Approval), [Influencity](https://influencity.com/blog/en/influencer-content-approval-how-agencies-balance-brand-control-and-creativity-at-scale))
- **Rounds and approval windows.** One to two revision rounds is the norm, and the count belongs in the contract. Approval windows are about 24–48 h for reels and 48–72 h for feed posts. Late approvals are a leading cause of missed posting dates. ([Superfiliate](https://www.superfiliate.com/field-guide/chapter/influencer-content-approval-best-practices), [Influencer Marketing Hub](https://influencermarketinghub.com/influencer-collaborations-revision-limits/), [InfluenceFlow](https://influenceflow.io/resources/influencer-collaboration-and-content-approvals-the-complete-2026-guide))
- **What contracts should spell out for every deliverable:**
  - format, count, tags and posting window;
  - how long the post stays up;
  - the proof the brand wants, usually insights screenshots.

  ([Toptal](https://www.toptal.com/creator/post/influencer-contracts), [Modash](https://www.modash.io/blog/influencer-contracts), [Sprout Social](https://sproutsocial.com/insights/influencer-contract-template/))
- **Timecoded notes.** Video feedback tools pin each note to a second of the video and keep each version's notes. That stops "what did they mean?" round trips. ([Vimeo](https://vimeo.com/product/time-coded-video-feedback), [Adobe Premiere/Frame.io](https://helpx.adobe.com/premiere-pro-next/export-and-share/collaborate-with-others/add-comments-on-shared-projects.html))

**Instagram and ASCI rules that shape the checklist and results**

- **The paid partnership label.** It's needed whenever the creator is paid in any form, gifting included, and it's turned on in the post's advanced settings. ([Instagram](https://creators.instagram.com/earn-money/branded-content))
- **Partnership ad codes.** These matter only when the brand may run the post as an ad. ([Instagram](https://creators.instagram.com/earn-money/partnership-ads))
- **ASCI timings for video.** Check these against the current PDF before shipping the copy: older versions said 2 s for short videos. ([ASCI](https://www.ascionline.in/social/wp-content/uploads/2025/04/ASCI-Influencer-Guidelines.pdf))
  - 15 s or less: the label stays at least 3 s.
  - 15 s to 2 min: a third of the video.
  - Longer: the whole part that mentions the brand.
- **Instagram's API numbers.** It gives views, reach, likes, comments, shares and saves for reels. A story's numbers can be read only for 24 hours. ([Meta, media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights/), [Meta, insights](https://developers.facebook.com/docs/instagram-platform/insights))

**Creator pain points**

- **Late payment.** 41% of creators call it their biggest pain point, and most have been paid late. ([Marketing Brew](https://www.marketingbrew.com/stories/2025/03/28/survey-creators-seek-greater-transparency-in-brand-deals), [Campaign](https://www.campaignlive.com/article/1930824), [Digiday](https://digiday.com/future-of-tv/future-of-tv-briefing-the-creators-economys-very-loud-dirty-little-secret-of-brands-late-delayed-payments))
- **Revisions.** About a third report excessive revisions.
- **Usage rights.** Brands sometimes run posts as ads without agreed rights. ([exchange4media](https://www.exchange4media.com/influence-zone-news/behind-the-reels-influencers-call-out-red-flags-in-brand-collaborations-146328.html))
- **Late-payment searches.** DealDock's own query research shows "brand didn't pay" and net-30 searches with weak answers on page one ([query landscape](../../../DealDock/docs/seo/research/query-landscape-2026-11.md), DealDock repo).
- **How creators track deals today.** They use Notion and Sheets templates sold for $2–30, with statuses like "content in progress → submitted for approval → paid". ([Notion template](https://www.notion.com/ja/templates/brand-deal-tracker-for-creators), [Brand Deal Manager](https://365daysgrowth.gumroad.com/l/branddealmanager))

**Look and feel**

From this repo's [premium UX research](../research/01-premium-ux.md):
- Creators expect money front and centre, on the phone.
- A bright, playful, link-in-bio look would make DealDock read as a lightweight tool.
- No confetti on money events.

So the warmth comes from the creator's own content (covers) and from Docky, not from louder colours.

The old PRD ruled out kanban boards. The user has said earlier PRD decisions no longer bind. The Board here is a board of pieces (content), not a sales pipeline.

### What changed from §10

1. **Pieces, not deliverable lines.**
   - Every reel, story or session is its own piece. Each piece has:
     - a 9:16 cover;
     - a six-step line with dates (Brief, Draft, Changes, Round n, Live, Results);
     - its own brand review;
     - its own checklist;
     - its own results.
   - Reel 1 can be live with results due Friday while Reel 2 waits on the brand.
   - The app's four stages stay. "Changes asked" and "Results sent" show inside them.
2. **Docky noticed.**
   - One card per page, with one find open and its evidence (bank line, caption, message). The rest are one line each.
   - With several finds, "Review one at a time" opens a stack you clear with Y, N or →.
   - Order: money first, then anything dated this week, then offers and changes.
   - "Not this" stops repeats. Finds older than 7 days fold into "Older", with no pushes.
   - A deal row shows a small Docky dot. The deal page shows that deal's finds in the same card, so there is still one Mark paid.
3. **Before you post, per piece.** Three groups:
   - In the caption: DealDock reads it and marks found or missing, with Copy.
   - When you post, in Instagram: ticks.
   - In the video: ticks, with the ASCI rule worked out for that video ("0:42 → keep it up 14 s").
   - Items that aren't needed are struck through with the reason (for example, no partnership ad code while ads use isn't agreed).
4. **Posts and results (from H).**
   - Six numbers for a live reel.
   - The results message to the brand, written for you, with Copy and Mark sent.
   - A story shows how long its numbers can still be read.
   - A reel that isn't live shows when numbers will start.
5. **The three views of All deals:**
   - **List:** covers as tiles, with each piece's state.
   - **Board:** cards are pieces in five columns (To make, With the brand, Ready to post, Live, Done). Done groups under the deal, with the money it waits on, and a switch shows one card per deal.
   - **Calendar:** a month with every draft, brand answer, go-live, results date and payment. Open the calendar in Coming up lands here, and a day opens with the same one-tap actions. Week view is the same with times. On a phone it's a week strip with an agenda.
6. **Brand feedback by version.**
   - Notes are pinned to a second ("0:03"), and each round keeps its notes.
   - Rounds are counted against what was agreed. Past the limit, DealDock drafts a polite note about an extra round, priced from the rate card if it has one. It's a draft only.
7. **Small changes:**
   - The figures now read Owed, Paid in December, Next to post and In talks.
   - What was agreed gains "Results: 7 days after each post" and "Post as: collab".
   - Details names who reviews the reels, taken from the review link.

### What building it needs (beyond §6)

- **Split pieces at record time.** "2 reels" must become two deliverables when a deal is recorded. The v2 plan already said "1 Reel + 3 Stories becomes 4 deliverables", but the demo still stores "2 reels" as one item, with one go-live date and one revision count (`apps/web/src/lib/demo-store.ts:2119`).
- **Ticks per piece.** The checklist ticks (`DealTerms.disclosure`, `DealBriefTerms.checked`) are saved per deal today. They move onto each `DealDeliverable`, so ticking Reel 1 can't tick Reel 2.
- **New piece fields:**
  - a caption (pasted with the draft, or read from the live post), for the caption check;
  - a cover thumbnail (from the post, or the draft link);
  - the video length, for the ASCI timer.
- **Brand review:** notes with an optional second (`atSeconds`). The link page (flag `brandReview`) gains comment-at-time.
- **New terms:** `resultsDueDays` and `collabPost`. The rate card can hold an extra-round price.
- **Story numbers:** read within 24 hours of posting (flag `postDetection`). Typing them in from the archive stays possible.
- **Docky's finds:** ordering, folding after 7 days, and "Not this" memory, across the payment, post, offer and date finds (flags `paymentDetection`, `postDetection`).
- **Flags:** everything stays behind `dealsWorkspace`. Board and Calendar are views of it, not new flags.
- **Rules kept:**
  - nothing auto-sends;
  - emerald is for money only;
  - amber for late or missing;
  - red only for Void;
  - one Mark paid per page;
  - no "+" in the top bar.

### Decisions for the user

1. Is final v2 the design to build?
2. Should the Board default to pieces or to deals?
3. Is it OK to add the new data: a per-piece caption, thumbnail and ticks, timecoded notes, and the two new terms?

## 12. Final v3 (17 December): the opened deal, calmer (rejected, see §13)

The ask: the opened deal page in §11 (`deals-v2-opened.png`) shows too much at once. Fix it with design, not by deleting things.

| Image | What it shows |
| --- | --- |
| [deals-v3-opened.png](2026-12-17-deals-final-v3/deals-v3-opened.png) | The deal as it opens: one Next up, the pieces as a switcher, one piece open on the tab its stage needs, and summaries on the side |
| [deals-v3-opened-states.png](2026-12-17-deals-final-v3/deals-v3-opened-states.png) | What's one click away: Reel 2 once approved (Before you post opens), Reel 1 picked (Results opens), Money and all terms shown in full, Details shown, and the History drawer |

### What was wrong

The v2 page was about 2,800 px of eleven blocks, all open: five figures, a two-item Next up, three pieces with Reel 2 fully expanded, a three-column checklist, six result tiles with a message, a day-by-day activity log, Docky, a full money breakdown, eight terms and the details. Every block was useful, but nothing said which one mattered now, so the eye had nowhere to start.

### The fix: progressive disclosure, nothing removed

Research:

- NN/g, [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/): show the few things most people need first, and the rest on request. The first view should cover what's used most.
- NN/g, [Tabs, used right](https://www.nngroup.com/articles/tabs-used-right/): in-page tabs suit parallel content the reader doesn't need to compare side by side. Labels should be short and tell you what's inside, and what opens first signals what matters.
- ServiceNow Horizon, [Record page tabs](https://horizon.servicenow.com/workspace/components/record-page-tabs): don't split content people need together across tabs.
- Attio [record pages](https://attio.com/help/reference/managing-your-data/records/configure-record-pages), HoneyBook [projects](https://help.honeybook.com/en/articles/11648189-navigate-a-project) and Pipedrive [deal detail](https://support.pipedrive.com/en/article/deal-detail-view) all show a record as a summary plus tabs, with a side panel of key facts.

How the page applies it:

1. **One Next up.** The single most urgent step gets a full-width card with one button (Copy review link). Anything else on this deal is one line under it ("Also: send Reel 1's results by Fri 18 · Copy results").
2. **A lighter summary strip.** Four cells instead of five big figures: Money (received of total, with a bar), Owed (with "looks paid?"), Next post, Pieces (tiles, "2 of 3 done").
3. **Pieces as a switcher.** Each piece is a small card with its cover, stage, next date and a progress line. One is open at a time, the one that needs you, with a pointer into its panel. Two reels still never merge: each has its own card, steps, review, checklist and results.
4. **Tabs inside a piece.** Brand review, Before you post and Results. The labels carry state ("waiting", "6/10", "after Sat 19"), so a tab never hides a problem.
5. **Side panel as summaries.**
   - Docky: unchanged, one card, one Mark paid.
   - Money: the two invoice rows. Fee, GST, TDS and revenue open in place.
   - What was agreed: one line for what's agreed. The three terms not agreed stay visible as amber chips, with "Copy one question about all three". All 8 terms open in place.
6. **Details and History** sit in one slim row under the piece. Details open in place. History opens as a drawer with its filters.

The default tab follows the piece's stage:

| Piece stage | Tab that opens first |
| --- | --- |
| To make (drafting) | Before you post (what the brief asks for) |
| With the brand | Brand review |
| Ready to post | Before you post |
| Live, results not sent | Results |
| Done | Results |

The page remembers what you opened, per deal. Opening the deal again starts from the piece that needs you.

### Where everything went

| v2 block | v3 |
| --- | --- |
| Five figures | Four-cell strip |
| Next up, two items | One Next up card plus an "Also" line |
| Three pieces, Reel 2 expanded | Switcher plus one open piece |
| Reel 2's review thread | Brand review tab |
| Before you post (three columns, 6/10) | Before you post tab, same three columns |
| Posts and results, the message to the brand | Results tab, per piece |
| Activity by day | History drawer. Its latest line shows in the row |
| Docky | Same card |
| Money breakdown and invoices | Invoice rows. The breakdown opens in place |
| What was agreed, eight terms | Summary line, three missing terms as chips. All terms open in place |
| Details | One line. Shown in place |

Nothing is gone. The page drops from about 2,800 px to about 1,200 px, and the first screen shows what's happening, what to do and how the money stands.

The phone design in §11 (`deals-v2-phone.png`) already works this way: a pieces list, then one piece as a sheet. It needs no change.

### What building it needs

- No new data. This is layout only, inside the `dealsWorkspace` flag.
- Remember the open piece, tab and opened sections per deal, in local storage.
- Pick the default piece in this order: needs you now, then the next dated, then the latest. Pick the default tab from the stage table above.
- Tab labels must carry the piece's state, so nothing is hidden behind a quiet tab.
- Keyboard: ←/→ move between pieces, 1–3 pick a tab.

### Decisions for the user

1. Is v3 the opened page to build?
2. Should Details and History stay in the main column under the piece, or move back to the side panel?

## 13. The opened deal, final (17 December): everything shown, easy to read

The images now show the polished version from §14. The principles below still hold.

The feedback on §12: v3 hid information behind folds and called that a better design. The ask: show everything, even if the page is long, but present it so it doesn't overwhelm. Keep the pieces switcher and its tabs, which worked. Fold only what really doesn't matter, such as older history.

| Image | What it shows |
| --- | --- |
| [deals-opened.png](2026-12-17-deals-opened-final/deals-opened.png) | The whole page, with every section open |
| [deals-opened-in-use.png](2026-12-17-deals-opened-final/deals-opened-in-use.png) | The page in use: the header folds into one bar as you scroll; Reel 2 once approved (Before you post opens); Reel 1 picked (Results opens); which tab opens first; what the tab labels say |

### Research: long pages that don't overwhelm

- **People scroll when the page gives them reason to, and clusters of related content keep them reading.** Without clear groups, people leave short and long pages alike. NN/g, [Scrolling and attention](https://www.nngroup.com/articles/scrolling-and-attention/).
- **Lead with the conclusion.** Readers can stop at any point and still have the main fact. NN/g, [Inverted pyramid](https://www.nngroup.com/articles/inverted-pyramid/).
- **Long pages need in-page links**, and a sticky list that marks the section you've reached. NN/g, [In-page links](https://www.nngroup.com/articles/in-page-links-content-navigation/) and [Table of contents](https://www.nngroup.com/articles/table-of-contents/). The U.S. Web Design System uses [in-page navigation](https://designsystem.digital.gov/components/in-page-navigation) from three sections or three screen heights. Sticky headers must stay fixed and not cover content: NN/g, [Sticky headers](https://www.nngroup.com/articles/sticky-headers/).
- **Record pages:**
  - The primary column holds what defines the record.
  - The secondary column holds status, metadata and summaries.
  - Related content goes in one card, ordered by importance.

  Shopify Polaris, [Resource details layout](https://polaris.shopify.com/patterns/resource-details-layout).

### What the page does

1. **Two columns with clear jobs.**
   - Main column: what you act on, in the order you work: Next up, Pieces, Money, What was agreed.
   - Side panel: what you look up: Docky, Details, History.
   - v2 stacked money, eight terms and details in the narrow side panel. That made a second long column competing with the main one.
2. **The same shape for every section.** A heading on the page background, then a one-line answer in plain words, then the detail in one card. No boxes inside boxes. Examples:
   - "₹28,320 of ₹94,400 is paid. The ₹66,080 balance is due Tue 29, and Docky thinks it arrived today."
   - "Three things weren't agreed: best asked before Reel 2 goes live."
3. **Wide content laid out wide.**
   - Money is one bar with both payments labelled, an invoice table, and two ledgers side by side: the deal (fee, GST, terms, total) and the advance so far (paid, TDS held, reached your bank, counted as revenue).
   - What was agreed puts the six agreed terms in a grid on the left. The three not-agreed terms sit on the right on amber, each with "Copy a question", plus one button for all three.
4. **Next up shows both to-dos.** The one that blocks Saturday leads, with a violet edge and the filled button. Each to-do carries its date ("before Sat 19", "by Fri 18").
5. **Pieces keep the switcher and tabs.** The tab that opens first follows the stage (the table in §12 stands). Labels always carry state ("waiting", "6/10", "due Fri"), so nothing waits unseen behind a closed tab.
6. **Jump links: "On this page".** They sit under the figures, each with its state ("Money · ₹66,080 due", "What was agreed · 3 open"). On scroll, the deal header folds into one bar with the name, the stage, the jump links (the current section is dark) and the deal's next step.
7. **One fold:** older history ("Show 8 earlier updates"). Nothing else is collapsed.
8. **Calm by rule:**
   - One filled button per section.
   - Other actions are text links.
   - Colour only where it means something: violet for the brand, amber for missing or late, emerald for money in, red only for Void.
   - Amounts are right-aligned with tabular figures.

### Fixed on the way

The figures said "Received ₹24,000". That is the revenue counted (the fee without GST), not what was paid. The figures now read **Paid ₹28,320** (the advance invoice, with GST). The Money ledger shows the path from paid to revenue: ₹28,320 paid, ₹2,400 TDS held, ₹25,920 reached the bank, ₹24,000 counted.

### v2 → final, block by block

| v2 | Final |
| --- | --- |
| Five figures | Five figures, with Paid fixed |
| Next up, two rows | Next up, two rows, the blocking one first, each with its date |
| Three pieces stacked, Reel 2 expanded | Switcher plus one open piece with Brand review, Before you post and Results tabs |
| Before you post, a separate block | The piece's Before you post tab |
| Posts and results, a separate block | The piece's Results tab |
| Money, a tall side card | Main column, laid out wide |
| What was agreed, a tall side list | Main column: agreed grid plus a not-agreed panel |
| Details, side | Side, unchanged |
| Activity, main column | History, side; older entries fold |
| Docky, side | Side, unchanged, one Mark paid |

### What building it needs

- No new data beyond §11. Layout only, inside `dealsWorkspace`.
- Section answers are built from the deal's data, with one sentence template per state, not free text.
- The folding header: `position: sticky`, fixed (no slide-in), with `scroll-padding-top` so jump targets aren't covered. The current section is marked by scroll position.
- The open piece and tab are remembered per deal until the piece's stage changes.

### Decisions for the user

1. Is this the opened deal to build?
2. Should History sit in the side panel (as drawn) or at the bottom of the main column?

## 14. Polish pass on the opened deal (17 December)

The ask:

- Keep the placement from §13.
- Rethink the "On this page" bar.
- Redesign the top (the deal header and the figures).
- Make Money and What was agreed smaller.
- Replace the pointer under the selected piece.
- Polish Next up and the rest.
- Audit the result.

The images are the same files as §13: [deals-opened.png](2026-12-17-deals-opened-final/deals-opened.png) and [deals-opened-in-use.png](2026-12-17-deals-opened-final/deals-opened-in-use.png). The page went from about 2,780 px to about 1,850 px. Nothing was dropped.

### What changed

1. **"On this page" leaves the top.** The jump links appear only in the folded header, once you scroll past the deal's card. NN/g's [table of contents](https://nngroup.com/articles/table-of-contents) guidance describes this: a list that shows up after scrolling to a certain point.
2. **The top is one card.** The deal's name, stage, people and actions sit on top. Under them are three facts:
   - **Money:** "₹28,320 paid of ₹94,400", a bar, and "₹66,080 owed · due Tue 29 · looks paid?".
   - **Next post:** Reel 2's cover, Sat 19 Dec, 6 pm, "in 3 days · not approved yet".
   - **Pieces:** tiles, "2 of 3 done", and one dot per piece.

   Before, there were five figures of equal weight, and three of them were money.
3. **Next up.**
   - Each to-do shows its piece's cover, with a badge for the kind of step (review, results).
   - The first to-do says why it leads: "Blocks Saturday's post".
   - Date chips and buttons sit in fixed columns, so both rows line up.
4. **Pieces: a segmented switcher inside the card.** The selected piece is a raised white segment, and each segment has a stage dot and its next date. No pointer: the open piece sits in the same card as its switcher.
5. **Money, compact (about 210 px, was about 470).**
   - Two invoice rows, each with its state, amount, and icon actions (preview, PDF, more). Void lives under "more".
   - One line of totals: deal (fee + GST), TDS held, reached your bank, counted as revenue.
6. **What was agreed, compact (about 150 px, was about 310).**
   - Five terms in one row.
   - One amber strip for the three that aren't agreed. Each has a short hint and a copy button, and there's "Copy all three".

### Audit of the result

Fixed:

| Found | Fix |
| --- | --- |
| "Due Mon 21 Dec" sat next to "Goes live Sat 19", which read like a contradiction | Renamed to "Contract deadline Mon 21 Dec" |
| Payment terms appeared in both Money and What was agreed | Now only in What was agreed |
| "Paid by Pune Run Expo ₹28,320" repeated the invoice row | Removed. The totals line shows only figures found nowhere else |
| The "Agreed Thu 26 Nov" term repeated the header and the section answer | Removed from the term grid |
| Void was a red link always on show | Moved under the invoice's "more" menu, so red appears only when you go to void |
| The Exclusivity hint was cut off | Shortened to "Other race events?" |
| Five money-heavy figures at the top | One Money fact with paid, total and owed |

Kept on purpose:

- The piece's title shows in both its segment and the panel header. The header carries the stage and the go-live time.
- "Payment" and "Post as" wrap to two lines in the term row. That's easier to read than truncating a term.
- History stays in the side panel, with older updates folded.

### Decision for the user

Is this the opened deal page to build?

## 15. Last fixes and the design guide (17 December)

The ask:

- Remove the dotted line from the money at the top.
- Explain or fix the copy buttons in What was agreed.
- Audit the Deals home and the opened deal part by part.
- Make a design guide with images for every screen, state and transition across a deal's life, to build from.

The fixes:

1. **No dotted line in the money.** The bar shows only confirmed money. Docky's guess is a solid orange "Looks paid" chip on the owed line.
2. **What was agreed says what its buttons do.**
   - Each open term has "+ Add", which records the term in place.
   - "Ask Riya" writes one question that covers every open term. You copy it; DealDock never sends it.
   - This replaces the copy icons and "Copy all three" from §14.
3. **Next up holds only your to-dos.** Docky's finds stay in his card, so Mark paid appears once.
4. **The bank line follows the TDS rule.** The bank shows ₹60,480. Docky explains it: plus ₹5,600 TDS equals invoice DM-2026-27-003.
5. **"Brand approved" on the board card**, matching the deal page.

The guide is [2026-12-17-deals-design-guide/](2026-12-17-deals-design-guide/README.md). It has:

- 13 sheets;
- the part-by-part audit of both pages;
- the rules (the deal pill, which to-do leads, which tab opens first);
- motion;
- the data the design needs beyond §11;
- a suggested build order.

The opened-deal images in [2026-12-17-deals-opened-final/](2026-12-17-deals-opened-final/) now show these fixes.

### Decisions (answered 17 December)

1. The guide is the design to build.
2. "Only part arrived" is built now, with payments recorded per invoice.
3. History holds many dated notes (my recommendation, which the user accepted). The private note in Details stays as the deal's description.
4. Revisions offer "No limit", stored apart from "not agreed".

The build plan is `docs/superpowers/plans/2026-12-17-deals-redesign.md`.
