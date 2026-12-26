# Pending (not blocking launch)

Launch blockers are in [launch-pending.md](launch-pending.md). This file holds what is optional, comes later, or waits on a trigger. Updated 26 December 2026. The full history up to 7 December is in git (`git log -p pending.md`).

## Reviews: not needed for the pilot, each has a trigger

- **Chartered accountant.** Needed before invoices are turned on (`FEATURE_INVOICES_ENABLED` stays `"false"` in production), or before DealDock's own turnover nears ₹20 lakh a year, the GST registration threshold for services. Bring the questions at the end of this file, plus DealDock's own GST position: sole proprietor, not registered for GST, charging Indian creators in INR through Razorpay, and selling through Paddle as merchant of record outside India. After sign-off: set the flag to `"true"`, send one live invoice PDF as an Instagram file message (needs `PUBLIC_API_URL` on https), then remove the flag (see AGENTS.md "Feature flags").
- **Lawyer.** Needed before public signup, and before 13 May 2027, when most DPDP Rules obligations apply to every data fiduciary (notice, consent, security, breach notice, retention, rights). Also needed before any Indian creator uses speaking voice. Scope: privacy policy and terms (DealDock processes the DMs of creators' contacts on the creator's behalf; the grievance officer and retention periods are already in the policy), Meta's Platform Terms, AI providers handling message text, and the synthetic-audio disclosure rules.

## Gmail extras

Setup and Google verification are launch items ([launch-pending.md](launch-pending.md#2-gmail)).

- Optional: a Pub/Sub topic with Gmail push permission (`GMAIL_PUBSUB_TOPIC`, `GMAIL_PUBSUB_VERIFICATION_TOKEN`), so new mail appears within a minute instead of on the 2-minute poll. The code already handles it; this is setup only, in the `DealDock Gmail` Google Cloud project.
- Ways around the paid CASA assessment, if it's too costly or stalls (recommended, not yet decided: pilot on the free unverified tier, then CASA Tier 2 before the 100-user cap or public signup):
  - Stay on the unverified tier: free, up to 100 users, warning screen.
  - A provider's pre-verified Google app (Unipile on its self-serve plans; Nylas only on its annual Pro plan with the Accelerator add-on): no CASA of our own, but Google's consent screen names the provider, it becomes a subprocessor reading creators' mail, and the Gmail adapter has to be rewritten against its API.
  - Forwarding plus `gmail.send` (below): needs verification but no CASA, since `gmail.send` is only a sensitive scope.
- Fallback if Google verification stalls: creators forward brand mail to a DealDock address, and DealDock keeps only `gmail.send`, which needs no assessment. Replies the creator sends from Gmail itself would then be missed. This needs engineering work ([go-live guide](docs/go-live-2026-11-07.md), step 8).

## Meta after Advanced Access

- **Second review round:** `instagram_manage_insights` (proof of results), with Advanced Access (Unified Login names; `instagram_business_*` only for Instagram Login apps). Then turn on `META_INSIGHTS_ENABLED` and, once approved, `META_HUMAN_AGENT_ENABLED`.
- **Remove `META_ADVANCED_ACCESS_ENABLED`** from the registry and the onboarding Connect step once an account with no role on the app has connected ([launch-pending.md](launch-pending.md#4-instagram-checks-now-that-the-app-is-live)). Meta approved the app on 25 December, and the flag is on in production.
- **Unified Login questions** (`META_UNIFIED_LOGIN_ENABLED`), to answer from the logs and during the A7b removal:
  - Is `/me/assigned_instagram_accounts` empty when the app and the account share a portfolio? The `debug_token` fallback then applies.
  - Is `expires_in` absent for "never" tokens, and does the exchange need `redirect_uri`?
  - Do echoes (`is_echo`) arrive?
  - Is the comment id `comment_id` or `id`?
  - Do `/{ig-id}/conversations`, attachment shapes and `from` ids match?
  - Do audio and PDF sends work on graph.facebook.com?
  - Does HUMAN_AGENT work once approved?
  - Are the insight metric names valid there?
  - What does `X-Business-Use-Case-Usage` look like for sends?
  - Which id does the deletion `signed_request` carry?

  Remove the flag once Instagram Login is no longer used.

## Limits of the comment reader (25 December)

- It reads the newest 50 comments on each of the last 10 posts, and not replies to comments. Comment webhooks bring new comments on any post within seconds (checked 26 December). Read more posts only if creators miss leads on older ones.
- Unsent messages should come through Meta's webhook (`is_deleted`) now that the app is live; that hasn't been seen yet. The two-minute sync also checks what arrived in the last two hours (`apps/api/src/unsent-sync.ts`): it erases a message only when its conversation still lists others, no longer lists this one, and Instagram says it's gone. So a conversation's only message, or one unsent more than two hours after it arrived, waits for the webhook.

## Tracing

- A DM's Sentry trace shows the worker's side but not the webhook request that brought it (seen 26 December). The API traces 20% of requests, so it may only have been left out; look again when one is sampled, or always trace `/webhooks/instagram` for a day.

## Hosting and backups (owner, before real creators)

The owner decided on 25 December to skip both for now.

- **Vercel Pro** on the account that serves `app.dealdock.io`, before the first creator pays: Vercel's free plan forbids commercial use. Still on Hobby on 25 December. Set a spend limit at the same time. Steps: [runbook item 15](docs/launch-runbook.md#15-vercel-pro).
- **Railway backups and a restore drill**, before real creators' data is in production. Checked 25 December: production is on Railway Hobby with no backup schedule and one backup, which Railway made itself on 13 December and which expires on 12 January. Scheduled and manual backups need Railway Pro, so either upgrade or build E6 (below) first. Steps: [runbook item 16](docs/launch-runbook.md#16-railway-backups-and-restore-drill).

## Accounts (owner)

- **Decide whether this repository stays public.** It is public on GitHub (checked 25 December), so anyone can read the code, these lists and the launch docs. A scan for live keys found none in the current files; older commits weren't scanned. Going private uses up GitHub's free Actions minutes, and the browser gate is the biggest user of them.
- **Two-factor login** on Meta (business portfolio and developer account), Paddle, Doppler (most important: it holds every secret), Vercel, Railway, GitHub, Clerk, Sentry, PostHog, Razorpay, Google and the registrar. Keep the recovery codes in a password manager, and make sure the co-founder can get in.
- **Domain (A9):** turn on auto-renew and the transfer lock for `dealdock.io` (expires 25 Oct 2027, renews at about ₹7,259).
- **Old Vercel project:** disconnect or delete `dealdock-app-web` in `infinitys-projects`, which posts a failing check on every PR. Safe to remove: `app.dealdock.io` is served by the project `dealdock-app` in the marketing site's account (checked 26 December).
- Optional: a stricter Sentry "every new issue" alert if the high-priority alert proves too quiet.

## Engineering

- **A click can lose to the inbox opening its first conversation** (seen once in CI on 26 December, `tests/e2e/frame.spec.ts` "Creators opens a short menu"). On a wide screen `/inbox` replaces itself with the top conversation (`inbox-pane.tsx`, the `topId` effect). A click on another place made while that loads was overridden once: the page ended on the conversation. Clicking before and after the replace, and a cold dev server, didn't reproduce it, so the effect probably runs a second time. If it returns, keep the trace. A red run on main also stops Railway deploying that commit.
- [ ] **E6** Nightly database dump stored off the host. Needed before real creators, unless Railway moves to Pro: Hobby can't schedule backups.
- [ ] Stale first-invoice claim sweep that reconciles by `requestKey`. **Merged (#20).** Paddle has no client `Idempotency-Key`, so #20 drops the header and finds the transaction by `custom_data.requestKey` instead. Left: check the Razorpay and Paddle lookups against each rail's sandbox once.
- [ ] Clerk: an expired session after Meta's login didn't recover through the server-side handshake. The in-app `/sign-in` covers it. **Merged (#21):** logs `x-clerk-auth-reason` on every Clerk redirect, `@clerk/nextjs` 6.39.12. Left: read that log line the next time it happens.
- [ ] Clerk advisory [GHSA-wpqf-h9rq-rg73](https://github.com/clerk/javascript/security/advisories/GHSA-wpqf-h9rq-rg73) in the API: `@clerk/backend` 1.34.0 is in the affected range, and the fix needs a major bump to 2.x. Only exploitable if the Clerk instance issues OIDC ID tokens (an OAuth application using Clerk as the identity provider), which DealDock doesn't today. Do it before adding one.
- [ ] Remove each feature flag once its feature is fully live in production (AGENTS.md "Feature flags"). The trigger for each is listed with its item: invoices after the CA sign-off, the `META_*` flags after Meta's reviews.
- [ ] Previously learned influence after a sample is excluded. **Merged (#22):** "Rebuild style" in Voice Studio resets learned rules and the card, and re-measures from the replies kept. Possible follow-up: replay the stored `Draft.editSignals`, so edit habits come back at once instead of with later sends.
- [ ] Hosting files (Dockerfiles, compose, Caddy, backup cron), only if moving to a VPS.

## Speaking voice (off; all of these before any creator uses it)

The first four were merged in **#23**; what's left is under each.

- [ ] **Consent ownership:** map the person authorized to grant writing or speaking consent to the particular creator account. An organization role alone isn't enough. #23 adds `IgAccount.consentSeatId` and enforces it. Left: an in-app way to name that person (today only `setAccountConsentSeat`, with no route or UI). Until then, agency (roster) workspaces can't turn on speaking voice, and their writing consent stays the owner's call.
- [ ] **Speaking-voice deletion:** keep vendor voice ids until deletion succeeds; use durable, retryable deletion when a voice is replaced or withdrawn. Done in #23. Left: an alert for rows stuck as `provider_unconfigured`, and a voice cloned just before an API crash is never recorded for deletion.
- [ ] **Audio approval:** bind approval to the exact previewed clip, text and voice revision, and prevent duplicate synthesis. Done in #23.
- [ ] **Synthetic-audio disclosure:** India's IT Rules have required a "prominently prefixed audio disclosure" since 20 February 2026. #23 speaks the prefix in the clip (Hindi for Devanagari replies, English otherwise) and fails the send without it. Left: legal review of the wording (and a native speaker for the Hindi), and whether disclosure should be required outside India too. See [the workflow review](docs/workflow-and-functionality-review-2026-11-04.md).
- [ ] **Speech provider and rights:** account-specific consent and rights, processor terms, deletion proof, listening tests per language, and real Meta audio delivery.

## Learn from the pilot

- [ ] Time to first useful draft and first confirmed sale, with creators on real phones and networks.
- [ ] Large-inbox latency and memory; move from full cursor scans to server-filtered incremental lists when needed.
- [ ] Learning quality and authorship ambiguity: outbound messages don't identify which person wrote them.
- [ ] Audio-only review navigation, transcript fallback and expired-media recovery, before promising full incoming-audio support.

## Redesign v2 (built; on by default since 22 December, except two)

Thirteen of the flags below default to on since 22 December: they're kill switches now (set the env var to `"false"` to turn one off). Watch each in the pilot as its line says, then remove the flag. `revenueReports` and `invoiceLinks` stay off until the accountant's review (AGENTS.md "Feature flags").

- [ ] Onboarding asks for prices before the Leak Scan. They could move after the reveal: saving prices now works out the open conversations again.
- [ ] The classify prompt still asks the model for a value range that nothing uses (estimates come from `estimateDeal`). Take it out of the prompt and schema the next time the paid quality eval runs.
- [ ] Docky follow-ups from the 12 December plan, not built yet: a morning brief notification and "Ask Docky" (both behind a flag), and the dealdock.io promises the app doesn't keep yet. (The draft's tone controls shipped on 13 December: four steering chips plus "Tell Docky what to change…".)
- [ ] Redesign v2 (docs/redesign/2026-12-13-redesign-v2-plan.md): all four phases are built (13 December), and phases 2 to 4 are off by default until reviewed. In demo mode, Settings → Previews turns each on in that browser only. Left for later:
  - Docky laughing for 1.5s after a send.
  - Celebrating on the deal sheet itself (Today celebrates for ten minutes after).
  - Real photos for creators in the sidebar.
  - Copying the new `concerned` face into the site's rig kit (dealdock.io `design-assets/docky`, `reference/moods.webp`) so the two stay in step.
  - Deliverable reminders (Deals): a push the day before a draft is due or a post goes live, as a worker notification job. It reminds the creator only and never messages the brand.
  - Docky's read suggesting "Set draft due" from the dates a brand named.
  - About you on Roster: each creator has their own; the workspace's answers don't act as defaults yet (the plan's "business-profile" pattern).
- [ ] **Redesign v2 flags.** What to watch for each during the pilot; once it's settled, remove the flag from the registry, the routes and the web (AGENTS.md "Feature flags"). Lines that say "before turning it on" now mean "in the first weeks of the pilot", except for `revenueReports` and `invoiceLinks`, which stay off:
  - [ ] `dealRead` (`FEATURE_DEAL_READ_ENABLED`): check the read on real brand messages and emails, especially budgets and the rate-card quote, before turning it on. The column (`Classification.dealRead`, migration `202612130001_deal_read`) stays empty while it's off.
  - [ ] `dealsWorkspace` (`FEATURE_DEALS_WORKSPACE_ENABLED`): try the deliverable statuses and the brief with a pilot creator on a phone.
  - [ ] `creatorKnowledge` (`FEATURE_CREATOR_KNOWLEDGE_ENABLED`): migration `202612130002_creator_knowledge` adds `IgAccount.knowledge`. Check that drafts use the facts and FAQ answers without inventing others, on the Claude and Groq pipelines, before turning it on.
  - [ ] `instagramProfileSync` (`FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED`): migration `202612140001_instagram_profile` adds `IgAccount.instagramProfile`, `instagramProfileFetchedAt` and `rateCardStats`. Connect a real pilot account and check the numbers against the Instagram app (engagement is likes and comments per recent post over followers), that a hidden like count is left out, and that the rate card shows them only after the creator turns them on. Audience demographics stay behind `insights` (App Review).
  - [ ] `brandReview` (`FEATURE_BRAND_REVIEW_ENABLED`): migration `202612140002_brand_review` adds `DeliverableReview`. Send a real draft link to a pilot brand and check, on their phone, that `/approve/<token>` opens without an account and shows no amounts, that "Ask for changes" counts a revision and an approval moves the deliverable, and that the public routes' limits (60 reads and 10 answers a minute per IP) see the brand's real IP behind the production proxy. Links last 30 days. Not built yet: the brand giving billing details (GSTIN, address) on the same page, which waits on the invoice sign-off, and results shown to the brand on the page once the post is live.
  - [ ] `postDetection` (`FEATURE_POST_DETECTION_ENABLED`): migration `202612140003_post_payment_detection` adds `PostSuggestion` and `IgAccount.postsScannedAt`. Connect a real pilot account and check that a sponsored reel is asked about once, under the right deliverable, that an unrelated post isn't, and that the scan stays inside the Graph budget (one read of 25 posts per account at most every 30 minutes, and only for accounts with a deal agreed in the last 180 days). Not built yet: stories (they expire after 24 hours and need a webhook or a frequent read), and posts made as a collaborator on the brand's account. Results at 24 hours and 7 days use the existing results flow behind `insights`.
  - [ ] `paymentDetection` (`FEATURE_PAYMENT_DETECTION_ENABLED`): migration `202612140003_post_payment_detection` adds `Message.paymentHintDismissedAt`. Check the wording on real payment messages and bank alerts (Indian banks, UPI apps, PayPal, Wise), especially "will pay" and "not yet" that must not count. A message in another conversation only counts when its amount matches what a deal owes or an invoice's total exactly. Bank SMS and email alerts reach DealDock only when they arrive in a connected inbox.
  - [ ] `draftQueue` (`FEATURE_DRAFT_QUEUE_ENABLED`): no migration. Try `/drafts` with a pilot creator on a phone: the queue is fixed when it opens, Approve & send is the usual undoable send (a toast with Undo, then the API send route with its idempotency key), and drafts with a purpose (invoice notes, follow-ups), a closed reply window, an account to reconnect or voice consent off send the creator to the conversation instead.
  - [ ] `revenueReports` (`FEATURE_REVENUE_REPORTS_ENABLED`): no migration. A chartered accountant checks Year and tax and `/ledger/report.csv` before it's turned on: months by when the money arrived in the workspace's time zone, GST from invoices issued in the range (voided ones left out), TDS from the invoice a payment settled or else the deal, and the financial year (April for INR, GBP and NZD; July for AUD; January otherwise). Not built yet: barter value and its TDS under section 194R, and a GSTR-1 style export.
  - [ ] `leaveToMe` (`FEATURE_LEAVE_TO_ME_ENABLED`): migration `202612200001_creators_and_leave_to_me` adds `IgAccount.leaveToMe`. Try the built-in topics on a pilot creator's real messages (a contract, a payment dispute, a legal notice, a health question) and check that ordinary brand messages with words like "contract value" aren't held back too often, that the holding line goes out only when a person approves it, and that "Draft an answer anyway" still works.
  - [ ] `creatorPages` (`FEATURE_CREATOR_PAGES_ENABLED`): the same migration adds the goal, who looks after a creator, the cover and `CreatorNote`. Try it with a real manager on Roster and with a solo creator on a phone. "Looked after by" is a name on the list and gives nobody access. Not built yet: alerts going to that person first, private links a creator opens without an account (answering questions, reconnecting Instagram; wait for a security review), and the manager's cut and monthly statement (wait for an accountant). When the flag goes, remove All creators (`components/creators/all-creators.tsx`) and the rail's short menu.
  - [ ] `brandPage` (`FEATURE_BRAND_PAGE_ENABLED`): the same migration adds `IgAccount.brandPage`. The link is public, so review what it shows: the posts, brands and first free date the creator picked, the niche and city once something is picked, and never an amount, a reason or another creator. People who already have the link see the new parts as soon as they're turned on; the page says so before they're picked.
  - [ ] `brandShortlist` (`FEATURE_BRAND_SHORTLIST_ENABLED`): the same migration adds `Shortlist`. Review the public page `/s/<token>` (30 days, can be turned off, not indexed, 60 reads a minute per IP) and check the limit sees the brand's real IP behind the production proxy. Agree with each creator on Roster that their prices may be shown this way.
  - [ ] `dockyPage` (`FEATURE_DOCKY_PAGE_ENABLED`): no migration and no API routes. Open `/docky` on Solo, Studio and Roster, on a desk and a phone, and check each find still opens its usual confirmation, Teach me saves with Undo, and nothing on the page sends. Then turn it on and remove the flag; Today's in-place "See all" goes with it.
  - [ ] `invoiceLinks` (`FEATURE_INVOICE_LINKS_ENABLED`): migration `202612210001_invoice_links` adds `Invoice.linkToken`. It shows only while `invoices` is on, so it waits on the accountant too. Review the public page `/invoice/<token>`: anyone with the link sees the creator's billing name, address, tax number and payment details, what's left to pay and the PDF. It has no end date: the creator turns it off from the invoice's menu. A voided invoice says it was cancelled, and a deleted deal's link stops working. Check the limits (60 reads and 20 PDFs a minute per IP) see the brand's real IP behind the production proxy, and that the page isn't indexed.
- [ ] **Smaller UX follow-ups from the 14 December audit**, not built in phase E: a week strip on Today, a creator filter on Today for Roster, how often each Your voice rule is used, deleting a sale from its edit sheet, moving the pipeline and reply-speed cards, an edge fade on the inbox's tabs, chevrons on Activity rows, and an Instagram data row in Settings.

## Later

- WhatsApp (about 3–5 weeks plus Meta approvals) and TikTok for creators outside India (about 3–4 weeks plus TikTok's reviews). Details in [the go-live guide](docs/go-live-2026-11-07.md#whatsapp-scopes-steps-effort-and-blockers).
- Semantic search, deeper agency analytics and database RLS stay demand-led. Keep the pilot text-first and personally onboarded. Nothing auto-sends, and the worker never gains the ability to send.

## Before invoices go live (chartered accountant review)

The invoice PDFs follow the rules below. A chartered accountant should confirm or correct each one before any creator issues a real invoice.

- [ ] **Fee excludes tax.** The deal fee excludes GST/VAT, and tax is added on top. Revenue records what was received plus TDS, minus tax, so GST never counts as revenue.
- [ ] **Reverse charge.** Every GST invoice prints "Reverse charge: No". Sponsorship services supplied to companies and partnerships may fall under reverse charge, which is not modelled yet.
- [ ] **Export of services.** Any recipient outside India is treated as an export (zero-rated under a LUT, otherwise IGST). It is not checked whether an INR-priced invoice paid in rupees still qualifies as an export.
- [ ] **Signature.** The PDF says no signature is required. Confirm whether a digital signature is needed on GST invoices.
- [ ] **Declaration wording.** The LUT and IGST export declarations use short wording, not the full statutory text.
- [ ] **Voided invoices.** Voiding has no credit note.
- [ ] **Validation.** PAN holder-type letters and the LUT ARN format are checked loosely.
- [ ] **Invoice numbers.** Each workspace or creator has a prefix of up to 4 characters, then the financial year, then a sequence (`PREFIX-2026-27-001`). Numbers stay within GST's 16 characters.
- [ ] **E-invoicing (IRN)** for turnover above ₹5 crore is not built.
- [ ] **UPI QR.** The QR is shown only for Indian payers on invoices up to ₹1,00,000, the usual UPI limit.
- [ ] **SAC code.** Confirm the default SAC code creators should use for sponsored content and coaching.
