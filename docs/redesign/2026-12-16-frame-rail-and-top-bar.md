# The frame: dark labelled rail and top search bar (decided 16 December 2026)

**Status:** decided, not built yet. Mockups:
- [`sidenav-dark-rail.png`](2026-12-14-today/sidenav-dark-rail.png): option D, the chosen rail.
- [`search-placement-options.png`](2026-12-14-today/search-placement-options.png): option 1, the chosen search.
- [`mockup-e1-v3-dark-rail.png`](2026-12-14-today/mockup-e1-v3-dark-rail.png): Today inside the frame.
- [`inbox-chosen-2-with-next-steps.png`](2026-12-16-inbox/inbox-chosen-2-with-next-steps.png): the Inbox inside the frame.

## What was decided

- **Rail:** option D, a dark rail with an icon and a short label under it, 78px wide, on every workspace screen from `md` up.
  - It never expands: no hover peek, no expanded or pinned mode, no mode setting.
  - A hover or focus tooltip shows the label and the keyboard shortcut, where the item has one.
- **Search:** a slim top bar on every workspace screen, with search at the right (option 1).
- **No "+" button anywhere in the frame.** Its uses are covered elsewhere:
  - Record a deal: on Today, in a conversation and on Revenue.
  - Add an offer and share the rate card: on Offers.
  - Add a creator: in Settings.
  - All of these, plus "Set monthly goal", are in the Ctrl K palette.
- **Phone:** keeps today's bottom tab bar. The rail and the top bar are for `md` and up.

## The rail, top to bottom

1. **The D mark:** links to Today. No wordmark.
2. **Today**
3. **Inbox:** carries the needs-you badge, using today's count (`needsYouCount`). Active on `/inbox`, `/thread/*` and `/review`.
4. **Deals:** only while `dealsWorkspace` is on, as today.
5. **Revenue:** `/ledger`.
6. **Studio:** one page with tabs **Voice · Offers · About you**.
   - The About you tab shows only while `creatorKnowledge` is on.
   - Keep the existing routes (`/voice`, `/offers`, `/about-you`) working: each opens Studio on its tab, so deep links, e2e and the palette keep working.
   - Studio is active on all three.
7. **Creators:** roster tier with more than one account only, as today.
   - Opens a short flyout listing **All creators** (`/roster`), then each account with its waiting count, or a "Reconnect" mark when it isn't active.
   - Each account links to `/inbox?account=…`, as the sidebar does now.
   - The flyout is a menu: Esc closes it, focus returns to the button, arrow keys move through it.

Then, pinned to the bottom:

8. **Docky:**
   - Uses Docky's head from `/public/docky/*` art or the `<Docky>` component. Never redraw him.
   - Badge: the number of finds ready to apply, from the Today finds lib.
   - Opens Today scrolled to Docky's finds, with the card expanded.
   - With no finds, he shows with no badge.
9. **Settings:** active on `/settings` and `/activity`.
10. **The signed-in person's avatar:** opens today's account menu.

## How the rail looks

- **Background:** near-black ink, the same hue family as the mockups. Light text at about 55% for idle items, white for the active one.
- **Active item:** a soft lighter tile behind icon and label, with the icon in brand orange.
- **Badges:**
  - the Inbox count is red with white text, as now;
  - Docky's count is brand orange.
- **Dark theme:** the rail sits slightly lighter than the page, with a hairline edge, so it doesn't merge into a dark canvas.
- **Instant nav:** keep `usePendingNav`, so the clicked item lights at once.
- **Focus:** each item has a visible focus ring that contrasts on the dark rail.

## The top bar

- **Size and position:** about 56px, sticky at the top of the content column, on every workspace screen from `md` up. It sits under the demo banner when that shows.
- **Left:** a breadcrumb or page title, such as "Inbox", or "Studio › Offers".
- **Right:** the search field, about 380px, with a placeholder and a `Ctrl K` hint (`⌘K` on Mac).
  - **On most screens:** "Search conversations, deals, brands…". Clicking or focusing it opens the existing command palette. No second search engine.
  - **On the Inbox (`/inbox`, `/thread/*`):** the placeholder is "Search this inbox…".
    - Typing filters the conversation list through the same `?q=` parameter the list's own search box uses now.
    - The list's own search box is removed, so there is only one search.
    - Esc clears it.
    - Ctrl K still opens the palette.
- **Nothing else in the bar:** no "+", no avatar, no bell.

## Out of scope

- Today's content (being built separately).
- The Inbox redesign (next, see [`2026-12-16-inbox-audit.md`](2026-12-16-inbox-audit.md) §6–7).
- New feature flags: this is a restyle of existing navigation.
