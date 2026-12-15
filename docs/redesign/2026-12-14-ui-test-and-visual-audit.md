# DealDock: hands-on UI test and visual audit (14 December 2026)

**Status:** done in the working tree. Every bug listed here is fixed, and the visual changes are in place as DESIGN.md v4, "Crisp workspace".

**What was checked:** the demo app with every redesign preview switched on.

- **Browser.** Chromium, driven by Playwright. The desktop app's built-in browser pane wasn't available in this session.
- **Sizes.** Desk at 1440 × 900, phone at 390 × 844, and dark mode.
- **Click-through.** A crawler opened 30 routes and clicked each of their 409 buttons, tabs, switches, disclosures and checkboxes, one at a time, each on a fresh page load. It recorded page errors, failed requests, layout overflow, 404s and controls that changed nothing.
- **Phone click-through.** The same crawl at 390 × 844 on the 16 busiest routes (Today, Inbox, two conversations, Deals and a deal, Revenue and Year and tax, Offers, All creators, Activity, Settings, About you, Ready drafts, Your voice, Review): 211 controls. Its only new findings are bugs 9 and 10 below.
- **Links.** Every internal link the crawl found, 88 in all, loaded once: no 404s and no page or console errors.
- **Checked by hand.** Anything the crawler flagged, plus the flows it can't reach:
  - the record-a-deal, mark-paid and get-approval sheets;
  - the command palette;
  - CSV exports;
  - the public rate card link;
  - roster sorting;
  - the comment-lead reply;
  - onboarding, sign-in and the 404 page.

Before and after screenshots are in [`2026-12-14-ui-test/`](2026-12-14-ui-test/).

---

## 1. What was broken, and the fix

| # | Where | What happened | Fix |
|---|---|---|---|
| 1 | Inbox › Comments, a lead's reply | **Draft again** fetched a new draft but the text box kept the old text, so the button looked dead. | The reply box takes the new draft when Draft again is pressed. It also takes a newly arrived draft if the person hasn't started editing (`components/comment-leads.tsx`). |
| 2 | A conversation on a wide desk (≥1380px) | The deal panel on the right was 29px too tall for its pane, so the whole pane scrolled. The sender's avatar was cut off at the top under the demo banner. | The desk pane is a size container, and the panel is exactly as tall as the pane (`100cqh`) under any banner (`app/(desk)/layout.tsx`, `components/conversation.tsx`). |
| 3 | Command palette | Search used cmdk's scattered-letter matching. "voice" listed a dozen conversations whose previews merely contained those letters, and Enter opened @arjun.lifts. "kesar" could open Settings › Comment leads. | A new filter (`lib/palette-filter.ts`, with tests) matches only text as typed. An item named by the query comes first, so "voice" opens Your voice. Conversations rank by handle and name, then by what they say. While you type, places come first, then conversations, then actions. |
| 4 | All creators › the table | Clicking the column it was already sorted by did nothing. | A second click reverses the order. `aria-sort` and the arrow follow it. The desk hint now reads "Sort by any column; again to reverse" instead of "Tap a column to sort" (`app/roster/page.tsx`). |
| 5 | Settings › Connections | A healthy account said **Connected** in emerald, which breaks "emerald is money only". | Healthy is quiet grey text. Only problems are coloured (`app/settings/page.tsx`). |
| 6 | Activity | The six filter chips and the person picker didn't fit one line, so "Settings & team" sat alone on a second row. | The page uses the shared container, so on a 1440px desk the chips and picker fit one line (see §3). Narrower windows still wrap them, which is fine. |
| 7 | Every sheet (Get approval, Record a deal…) | The first field started right under the sheet's subtitle. | Sheet bodies get 8px above their content (`components/ui/sheet.tsx`). |
| 8 | Deal page, on large screens | The "looks paid" card had its buttons squeezed beside four lines of wrapped text. | In the deal page's side column the card stacks: the text, then Mark paid and Not a payment (`components/detection.tsx`). |
| 9 | Icon button tooltips near the screen edge | A tooltip was always centred on its button, so near the right edge (Revenue's Export CSV on a narrow window) it ran 3px past the screen and the page scrolled sideways. | A tooltip near an edge lines up with that edge instead (`components/ui/button.tsx`). |
| 10 | Slide to send, on phones | A tap on the slider did nothing at all, so it could look broken. | A tap nudges the arrow out and back, showing that it slides. It still sends nothing; only a full slide (or Enter) sends (`components/kit.tsx`). A phone e2e test pins that a tap sends nothing. |

**Checked by hand and working.** The crawler flagged these, but they were false alarms:

- **No visible change on click:**
  - CSV and accountant exports download `dealdock-revenue.csv` and `dealdock-revenue-2026-04-to-2027-03.csv`;
  - the email attachment downloads;
  - brief checkboxes tick;
  - the voice sample chips fill the text box (on phones too);
  - the coaching stage control moves the stage (on phones too).
- **Already selected:** tabs and chips such as Needs you and Everything.
- **Navigated after the crawler stopped watching:** the Today hero links open the inbox and the draft queue.
- **A one-off page error** during invoice preview came from a hot reload while files were being edited. It didn't happen again on a clean load.

---

## 2. What the screens looked like (before)

- **Bubbly.** The radius scale was 8/12/16/22/28. Every grey well inside a card was 28px round, and cards were 20–26px. Buttons were capsules, and the money and primary buttons had coloured glows. Next to the flat data the app shows, it read as a consumer toy more than a desk.
- **Heavy.** Deliverables, invoices and pipeline counts were grey wells inside white cards, boxes within boxes. Secondary buttons and inputs were grey fills that looked disabled next to white cards.
- **Every page started somewhere else.** Each page centred its own width (640, 760, 860, 880, 920, 1040, 1100, 1120, 1180, 1200 or 1240), so the title jumped sideways from tab to tab. On 1440px, Today started at x=272, Revenue at 312 and a deal at 432. The deal page was an 880px column with empty space on both sides.
- **Loud faces.** Every monogram was a saturated two-colour gradient. In lists, the avatars were the loudest thing on the screen.
- **Mixed headers.** Some pages had an uppercase micro eyebrow ("CONFIRMED BY YOU", "ROSTER", "@DIYA.MOVES") and some had none.
- **Small things.**
  - Activity made every day its own card.
  - About you right-aligned long answers, so their "Instagram" source tag dropped under them.
  - The coaching pipeline was four grey tiles.
  - The rate card link card put a short select and a lone button under a wide description.

## 3. What changed (after): DESIGN.md v4, "Crisp workspace"

The palette, Geist, Docky, emerald-for-money and the layout grammar are unchanged. Most of the change happens in the tokens and shared components, so every screen moved together.

| Area | v3 | v4 |
|---|---|---|
| Cards | 20–26px radius, faint 4% ring | `rounded-card`, 14px, with a 7.5% hairline edge and a softer lift |
| Wells, notes and icon tiles | 28px (`rounded-2xl`) | 12px |
| Inputs | Grey fill, 12px | White with an outline and a 1px shadow, 10px |
| Buttons | Capsules, 44px; primary and money with glows | Rounded rectangles. `sm` 32px at 8px radius, `md` 40px on desks (44px on phones) at 10px, `lg` 48px at 12px. No glows. Secondary is white with an outline |
| Icon buttons, segmented controls | Round | 8–10px squares; the segmented track is 10px with 8px thumbs |
| Canvas, wells | `#F3F3F6`, `#ECECF0` | `#F5F5F7`, `#F1F1F4` |
| Monograms | Saturated gradient | A soft tint of the hue with the initials in a deep shade of it, in both themes. The first try (72% hue) failed WCAG contrast for the orange and coral hues (3.76:1); at 55% every hue is 5.8:1 or better |
| Eyebrows | 11px uppercase, tracked | 13px sentence-case context line |
| Page container | 10 different centred widths | One 1200px container and left edge. About you (920), Activity (900) and the draft queue (820) are left-aligned inside it |
| Deal page | One 880px column | Two columns on large screens: deliverables and the brief on the left, "looks paid" and money and terms in a sticky column on the right |
| Deliverables | Grey wells | Outlined items |
| Activity | A card per day | One log card with quiet day bands |
| About you facts | Right-aligned values | A 200px label column with values beside it, so a long answer and its source tag read as one line |
| Coaching pipeline | Four grey tiles | One divided strip: stage on top, count below |
| Rate card link | Description, then select, then button | One row: description on the left, the creator and Create link on the right (wraps on phones) |

Not changed: chips, tags, toggles, avatars, status dots and the tab bar stay round. The hero cards, Docky, message bubbles and the slide-to-send gesture are as they were.

**Screenshots** (`2026-12-14-ui-test/<screen>-<before|after>.jpg`):

- Today, desk and phone
- a deal
- a conversation with the deal panel
- Revenue
- Offers
- About you
- Activity

## 4. Left for later

- **Sorting elsewhere.** All creators sorts by any column, either way. Deals and Revenue lists have no sort control yet.
- **Rate card page.** It is still one column of cards at 640px on a desk. That suits the phones it is mostly opened on, but a two-column grid would use a laptop screen better.
- **Today's right rail** ends well before the main column on long days. It is sticky, so this shows only in a full-page capture, not while scrolling.
