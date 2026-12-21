# Studio: audit and three directions (19 December 2026)

**Status:** three directions are drawn for review; B · Preview with the Workbench is chosen. Only Leave to me is built (section 9), and no design guide exists yet. The full guide comes before the rest is built, made with the `screen-design-guide` process as for Deals, Today, Inbox and Revenue. All three directions sit inside the app frame: the dark labelled rail and the slim top bar.

**Files:** the images are in [`2026-12-19-studio/`](2026-12-19-studio/).
- Today's screens are the `00-current-*.png` files: Voice, Offers and About you on desk, with every preview on, plus Voice on the phone.
- Each direction has a main sheet and an opened sheet:
  - A: [`a-profile.png`](2026-12-19-studio/a-profile.png) and [`a-profile-opened.png`](2026-12-19-studio/a-profile-opened.png)
  - B: [`b-preview.png`](2026-12-19-studio/b-preview.png) and [`b-preview-opened.png`](2026-12-19-studio/b-preview-opened.png)
  - C: [`c-coverage.png`](2026-12-19-studio/c-coverage.png) and [`c-coverage-opened.png`](2026-12-19-studio/c-coverage-opened.png)

## 1. What Studio is for

Studio holds what Docky knows. Most of it fills itself, from the replies the creator sends, their deals and their Instagram profile. The creator comes here to check, not to type. The page answers three questions, in this order:

1. **Does Docky sound like me?** This covers the voice, the rules drafts follow and the edits Docky picked up.
2. **What will Docky say about me?** This covers offers and prices, the creator's audience, their usual terms and their busy dates.
3. **What doesn't Docky know that brands keep asking?** These are the facts that were missing from real drafts.

Today the page answers the first two across three tabs and hides the third inside individual drafts.

## 2. What's wrong with it now

| Part | Found | Fix |
|---|---|---|
| Page header | Each tab has its own eyebrow, H1 and description, and the H1 repeats the crumb. | One header for all of Studio. The crumb names the page, so there is no H1 on desks. |
| Creator picker | There are three pickers in three places: the page's, "Offers for: Every offer", and one inside the rate card box. | One Studio picker, the same component as Inbox's. |
| Width | About you is about 860 px wide and the other tabs about 1140 px, so the page jumps when you switch tabs. | One width for every part of Studio. |
| Voice buttons | Voice has four or more filled ink buttons and 16 orange toggles. | One filled button per card. Switches only where something really turns on or off, as for rules and learning. |
| Docky's suggestions | They are spread over three lists: "Picked up from your edits", "From your deals", and missing facts hidden inside drafts. | One Docky card, with one item open, as on Deals and Revenue. |
| Score card | The 74% sits in a dark hero card. Dark is Revenue's money band, and the orange bars read as Docky. | The score becomes one plain line with its trend. |
| Offer cards | Every card repeats "Shared across all creators" and "Use in drafts", plus an unclear "Price per creator". The paused offer has a dashed border. | Say "shared" once. A creator's own price moves inside the offer. Paused is a grey pill. No dashed borders. |
| Rate card | The rate card link is on Offers, while About you has "Media kit and links". | Keep the rate card with offers and the media kit with About you, and name each clearly. |
| About you rows | About you has about 25 rows, roughly 19 of them "Not added". The "2 of 6 filled" banner doesn't match them. | Fields not yet added shrink into one line of "+ add" chips, and the counts come from the same rows. |
| Instagram numbers | Followers and engagement appear twice, in different formats (1.4L and 1,42,800). | Show each number once, under Your audience, with the Instagram glyph. |
| Source labels | The source labels are grey "Instagram" pills. | The Instagram glyph, with the source in small text. |
| Busy dates | Go-live "Block" suggestions sit beside a Busy dates list that is empty. | Busy dates fill themselves from Deals. The creator adds only shoots, travel and time off. |
| Try it | Try it sits at the bottom of Voice. | The preview moves up, or becomes the page itself (direction B). |
| Stop using my replies | The button's label doesn't say it deletes anything. Only its dialog says that the learned rules and style, plus unsent drafts, are deleted. | Name the button for what it does: "Turn off and delete what it learned". Keep the dialog. |
| Stale availability | "Next cohort starts 1 December" still shows on 18 December, and drafts still quote it. | Availability gets an optional end date. Once it passes, Docky asks for an update and the date shows in amber. |
| Demo data | The Founders Circle session is Sat 19 Dec on Studio but Tue 22 Dec in the Revenue guide. | Use Tue 22 Dec everywhere. The mockups do. |
| Labels | "Refresh", "Add all", "Block" and "Price per creator" don't say what they do. | Use "Check Instagram again", "Use 15 days", "Mark a day as busy" and "Set a price for one creator". |

## 3. What research says

These are patterns from well-known tools, not quotes:

- **Test a question and see the sources.** AI support assistants such as Intercom's Fin let you type a customer's question, read the answer, and see which articles and snippets it used. Checking an AI means reading what it would say.
- **Unanswered questions become a to-do list.** The same tools report questions the AI could not answer, grouped, so a person can add the missing content once.
- **Settings pages are property rows.** Linear and Stripe show settings as one row per fact: label, value, Edit. Empty fields don't take a full row.
- **From our own research** (`docs/research/`): creators don't want to fill in forms, and Studio should be "checked, not typed" (Dec 14 UX audit).

## 4. Three directions

All three use the same world:
- The creator is @diya.moves, who works in fitness from Pune.
- Voice: 74% of drafts are sent with light edits, up 26 points in 8 weeks. 86 have been sent with DealDock, 41% of them as written.
- Five offers, one of them paused (the corporate workshop). The cohort's "Next cohort starts 1 December" has passed.
- Brands asked three things Docky didn't know:
  - Tiffin Theory, the 90-minute workshop fee;
  - Monsoon Athletica, a 3-month ambassador rate;
  - three brands, average views per reel.
- Docky can answer 13 of the 26 things brands usually ask.

**A · Profile.** This keeps today's three tabs, but every tab becomes the same kind of page.
- A section index runs down the left.
- Facts are property rows: label, value, source, Edit.
- Fields not yet added shrink into "+ add" chips.
- Docky's card on the right lists what brands asked.
- Offers become a table.
- Opened: an offer in a side sheet, and a rule opened in place showing what it changed.
- It is the most familiar of the three. Checking still means reading facts and imagining the reply.

**B · Preview (recommended).** Studio becomes one page about the reply Docky would write.
- Pick a message: a brand asks your rate, coaching fees, a brand asks for your numbers, a workshop request, or paste your own. Read Docky's draft.
- Each part of the draft carries a number that points to the fact behind it: a greeting learned, a pinned rule, the Reel rate held back for the next reply, the sign-off.
- Missing facts show as orange gaps in the draft.
- Everything Docky knows is one list beside it.
- Opened: a fact edited beside the draft it shapes, and a gap answered once, saved to the offer, with the reply redone.
- Checking means reading a reply, and that is why creators come here. It costs a model call for each preview.

**C · Coverage.** Studio opens on one number: Docky can answer 13 of 26.
- Docky's queue of real unanswered questions sits beside it, each answerable in place.
- Below, one tile per area, each with a ring and its missing items.
- Opened: Usual terms as a checklist with a live reply preview, and a queue answer that moves the count and offers to redo three waiting drafts.
- The gaps are the clearest of the three. The score can feel like homework, and the list of 26 is DealDock's choice.

**Recommendation: B, keeping C's queue.** B is the only direction that answers "does Docky sound like me?" by showing a reply. Its "Docky needs your answer" card already carries C's queue. A's property rows are a good pattern for B's detail panes.

## 5. Data the design needs

- **How often each fact was used.** Examples: "Quoted in 9 drafts" and "used in 14 drafts this month". Each draft's `DraftContextSummary` lists its rules, offers and missing facts. The counts need those summaries stored and counted per fact. Needed by all three directions.
- **The queue of questions brands asked.** This means `missingFacts` gathered across threads, with who asked and when, and merged when they repeat ("3 brands asked"). Needed by all three.
- **An end date for an offer's availability**, so a passed date can be detected. Needed by all three.
- **Busy dates from Deals.** Shoot and go-live days come from deliverables, and the creator adds their own. Needed by all three.
- **A preview without a thread.** A draft for a sample message that is never saved and never sent. Today's Try it may already do this, so check it first. Needed by B.
- **Citations.** The model returns which span of the reply used which fact, and which fact it held back and why. This is the biggest new piece. Needed by B.
- **A fixed list of the 26 things brands ask**, plus a coverage count. Needed by C.
- **Each draft records the missing fact that held it back**, so Docky can offer "Redo 3 drafts". Needed by B and C.

## 6. Flags

- **Existing flags:**
  - `creatorKnowledge` hides About you, so its rows, chips and queue items go. In B, the library's About you group goes too.
  - `instagramProfileSync` hides every Instagram-sourced value and the "Check Instagram again" button.
- **When `creatorKnowledge` is off,** C's count would shrink to Offers and Busy dates, which is a weak first screen. That is a point against C.
- **The redesign itself needs no new flag.** B's citations reuse the existing Try it call. If citations need a new model output that hasn't been reviewed, they ship behind their own flag, and the preview works without numbers.

## 7. Decisions for you

1. **Which direction?** A, B (recommended) or C.
2. **Tabs:** in B, keep /voice, /offers and /about-you as deep links that open one Studio page with that part of the list open? Recommended: yes.
3. **Demo data:** move the Founders Circle session to Tue 22 Dec on Studio to match Revenue? Recommended: yes.

## 8. Round 2: research and three Preview options (19 Dec)

The user picked B with C's queue as Docky's card, and asked for more research on what similar tools offer, then two or three Preview mockups. Sheets: `2026-12-19-studio/v2-1-workbench.png`, `v2-2-checks.png`, `v2-3-live-phone.png`.

### What similar tools do

| Tool | What they offer | What we take |
|---|---|---|
| [Intercom Fin](https://www.intercom.com/help/en/articles/10521711-test-fin-ai-agent) | A test page; batch tests on real past questions; an [answer debugger](https://www.intercom.com/help/en/articles/8403222-fin-answer-debugging) that lists the sources used; [tone and answer length](https://www.intercom.com/help/en/articles/13177409-customize-fin-ai-agent-tone-of-voice-and-answer-length) presets; [guidance](https://www.intercom.com/help/en/articles/10210126-provide-fin-ai-agent-with-specific-guidance) for situations and handover | Saved checks rerun after a change; sources per reply; length presets; Leave to me |
| [Gorgias AI Agent](https://docs.gorgias.com/en-US/customize-how-ai-agent-behaves-567324) | Topics the agent hands over or won't answer; [tone presets plus custom](https://docs.gorgias.com/en-US/customize-ai-agents-tone-of-voice-5413645); a playground | Leave to me, with a holding line |
| [ManyChat AI](https://help.manychat.com/hc/en-us/articles/26782002914332-Manychat-AI-Behavior) | Behaviour (tone, topics it never covers) kept apart from knowledge; tone learned from your own replies | Your voice and Boundaries kept apart from What you sell and About you |
| [Jasper](https://help.jasper.ai/hc/en-us/articles/18618693085339-Brand-Voice) | Brand voice learned from examples, separate from knowledge, plus a [style guide](https://help.jasper.ai/hc/en-us/articles/25925092890011-Style-Guide) of words to use or avoid | Words you never use |
| [Delphi](https://www.sequoiacap.com/podcast/training-data-dara-ladjevardian/) | An interview mode that asks structured questions to fill gaps | Option 3's interview for Docky's questions |
| [Zendesk](https://support.zendesk.com/hc/en-us/articles/9877546283930) | A knowledge-gaps report: questions customers ask that the bot can't answer, grouped | Docky's "Brands asked, Docky didn't know", grouped with counts |
| [ChatGPT memory](https://openai.com/blog/memory-and-new-controls-for-chatgpt) | "Memory updated" notices that link to a list you can review or forget | "Docky noticed" with Keep it / Not me, and History with Undo |
| [GPT builder](https://help.openai.com/en/articles/8770868-gpt-builder) | Instructions apart from knowledge; a live preview while you edit | Option 3's live preview |
| [Passionfroot](https://help.passionfroot.me) and [Beacons](https://beacons.ai/i/media-kit) | Show a set price or hide it and ask the brand's budget; stats filled from the account | Each offer says how drafts and the rate card treat its price |
| India creator terms ([UpGrowth](https://upgrowth.in/influencer-marketing-pricing-india-2026/), [Global Law Experts](https://globallawexperts.com/news/influencer-agreements-in-india-15-clauses-every-creator-should-check)) | Usage rights, whitelisting and exclusivity priced as separate items; unclear revisions cause scope creep | Usual terms grows from 7 to 9 fields: usage, whitelisting and exclusivity are separate |

### What changes from B

- **Added:**
  - Saved checks: up to 10 real messages, rerun after a change, each marked Same, Changed or Needs you.
  - A comparison with a generic AI reply.
  - Leave to me: topics Docky doesn't answer. It writes a holding line and marks the thread in Inbox.
  - Words you never use.
  - Tone and length presets, with "Like you" as the default.
  - Hinglish level, set separately for brands and for followers.
  - "Docky noticed" items with Keep it / Not me.
  - History with Undo.
  - Each offer chooses how drafts and the rate card show its price.
- **Changed:**
  - Made-up scenario chips are replaced by real messages from Inbox, or a pasted one.
  - The score is no longer the hero: it is a small card with a split by deal type.
  - Docky's queue now groups what brands asked separately from what Docky noticed.
  - Usual terms has 9 fields.
- **Left out:**
  - Public rate pages, beyond the existing rate card link.
  - A chat with Docky to change settings.
  - Scores per draft before sending.

### The three options

1. **Workbench** (recommended): three panes, like Inbox: the library on the left, the reply with numbered facts in the middle, and Docky's card on the right. An opened fact takes Docky's place, so the draft stays in view.
2. **Checks:** tabs on top and a test bench. Saved checks are on the left; on the right, the reply sits beside a generic or earlier reply, tinted by source. A popover explains each tint. Docky's questions become a strip.
3. **Live phone:** sections with presets and sliders on the left, and an Instagram-style phone preview on the right that updates as you change them. Docky's questions become a two-minute interview.

### New data

- **Saved checks:** up to 10 thread references for each account, plus the last run's replies, so runs can be compared.
- **A generic reply:** the same message drafted with no voice, offers or rules. Preview only, never stored as a draft.
- **Leave-to-me topics**, each with an on/off switch, plus one holding line. Drafting must detect these topics.
- **Words to avoid:** a list of words, fed by words the creator keeps deleting from drafts.
- **A Hinglish level and a length preset** for each audience.
- **History:** a log of fact changes that can be undone.

### Flags

- **Leave to me changes what drafts say**, so it ships behind its own flag (for example `leaveToMe`), default off. Both states get tested.
- **The interview** is a view of the same queue, so it sits under `creatorKnowledge`.
- **Checks and the generic reply** are preview-only and need no flag.

### Decisions

4. **Which Preview option?** 1 Workbench (recommended), 2 Checks or 3 Live phone. Parts can move between them: the Checks list can live in option 1's picker, and the interview can open from option 1's "Answer all 4".
5. **Leave to me:** ship it with this redesign behind a flag, or later?

**Decided on 20 December:** decision 4 is **1 Workbench**. Decision 5 (Leave to me) was settled later the same day: built first, behind its flag (section 9).

## 9. What "Leave to me" does

Some messages shouldn't get a full answer from Docky, because only the creator can decide. Leave to me is a short list of those topics in Studio, each with a switch.

**The topics in the mockup** (option 3, phone) are contracts and agreements, payment disputes, legal notices, and health and injury advice, all switched on. Discount requests is there too, switched off. You can add your own.

**Example.** A follower writes: "My knee hurts when I squat. What should I do?"
- *Without it,* Docky drafts an answer. Advice about an injury in the creator's name is a real risk.
- *With "Health and injury advice" switched on,* Docky drafts only the holding line, "Heyy, let me check this properly and get back to you by tomorrow. – D", and marks the conversation for the creator in the Inbox.

Nothing is sent in either case. A person still reads and approves every reply.

**What it costs to build:** Docky has to recognise these topics reliably. A missed one gets a normal draft, and a wrong match gets a holding line where an answer was wanted. That needs its own test messages.

**Built on 20 December**, before the Workbench, behind `leaveToMe` (off by default). It's a section in Studio's Voice tab as that page is today; the Workbench redesign will move it.

- Five topics: contracts and agreements, payment disputes, legal notices, health and injury advice (all on) and discount requests (off), plus up to 5 of your own with the words to look for.
- A list of words decides first, with no model call. When it misses, the model can still name one of your topics while drafting. "Try a message" uses the list only and shows what would happen to a message you paste.
- The conversation says the topic is yours, and the Inbox row says "Answer this yourself". The draft is only the holding line. "Draft an answer anyway", or typing what to say, writes a real one.
- A likely scam never gets the holding line.
