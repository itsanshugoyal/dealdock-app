# Pending (not blocking launch)

Launch blockers are in [launch-pending.md](launch-pending.md). This file holds what is optional, comes later, or waits on a trigger. Updated 12 December 2026. The full history up to 7 December is in git (`git log -p pending.md`).

## Reviews: not needed for the pilot, each has a trigger

- **Chartered accountant.** Needed before invoices are turned on (`FEATURE_INVOICES_ENABLED` stays `"false"` in production), or before DealDock's own turnover nears ₹20 lakh a year, the GST registration threshold for services. Bring the questions at the end of this file, plus DealDock's own GST position: sole proprietor, not registered for GST, charging Indian creators in INR through Razorpay, and selling through Paddle as merchant of record outside India. After sign-off: set the flag to `"true"`, send one live invoice PDF as an Instagram file message (needs `PUBLIC_API_URL` on https), then remove the flag (see AGENTS.md "Feature flags").
- **Lawyer.** Needed before public signup, and before 13 May 2027, when most DPDP Rules obligations apply to every data fiduciary (notice, consent, security, breach notice, retention, rights). Also needed before any Indian creator uses speaking voice. Scope: privacy policy and terms (DealDock processes the DMs of creators' contacts on the creator's behalf; the grievance officer and retention periods are already in the policy), Meta's Platform Terms, AI providers handling message text, and the synthetic-audio disclosure rules.

## Gmail extras

Setup and Google verification are launch items ([launch-pending.md](launch-pending.md#2-gmail)).

- Optional: a Pub/Sub topic with Gmail push permission (`GMAIL_PUBSUB_TOPIC`, `GMAIL_PUBSUB_VERIFICATION_TOKEN`), so new mail appears within a minute instead of on the 2-minute poll. The code already handles it; this is setup only, in the Gmail Google Cloud project from launch item 2, so it waits for that project to exist.
- Ways around the paid CASA assessment, if it's too costly or stalls (recommended, not yet decided: pilot on the free unverified tier, then CASA Tier 2 before the 100-user cap or public signup):
  - Stay on the unverified tier: free, up to 100 users, warning screen.
  - A provider's pre-verified Google app (Unipile on its self-serve plans; Nylas only on its annual Pro plan with the Accelerator add-on): no CASA of our own, but Google's consent screen names the provider, it becomes a subprocessor reading creators' mail, and the Gmail adapter has to be rewritten against its API.
  - Forwarding plus `gmail.send` (below): needs verification but no CASA, since `gmail.send` is only a sensitive scope.
- Fallback if Google verification stalls: creators forward brand mail to a DealDock address, and DealDock keeps only `gmail.send`, which needs no assessment. Replies the creator sends from Gmail itself would then be missed. This needs engineering work ([go-live guide](docs/go-live-2026-11-07.md), step 8).

## Meta after Advanced Access

- **Second review round:** `instagram_manage_comments` (comment leads) and `instagram_manage_insights` (proof of results), each with Advanced Access (Unified Login names; `instagram_business_*` only for Instagram Login apps). Then turn on `META_COMMENTS_ENABLED`, `META_INSIGHTS_ENABLED` and, once approved, `META_HUMAN_AGENT_ENABLED`.
- **Remove `META_ADVANCED_ACCESS_ENABLED`** from the registry and the onboarding Connect step once it's on in production.
- **Unified Login questions** (`META_UNIFIED_LOGIN_ENABLED`), to answer on a live account during the first real DM and the A7b removal:
  - Is `/me/assigned_instagram_accounts` empty when the app and the account share a portfolio? The `debug_token` fallback then applies.
  - Is `expires_in` absent for "never" tokens, and does the exchange need `redirect_uri`?
  - Do echoes (`is_echo`) arrive?
  - Is the comment id `comment_id` or `id`?
  - Do `/{ig-id}/conversations`, attachment shapes and `from` ids match?
  - Do audio and PDF sends work on graph.facebook.com?
  - Does HUMAN_AGENT work once approved?
  - Are webhooks signed with the Meta App secret?
  - Are the insight metric names valid there?
  - What does `X-Business-Use-Case-Usage` look like for sends?
  - Which id does the deletion `signed_request` carry?

  Remove the flag once Instagram Login is no longer used.

## Hosting and backups (owner, before real creators)

- **Vercel Pro** on the account that serves `app.dealdock.io`, before the first creator pays: Vercel's free plan forbids commercial use. Set a spend limit at the same time. Steps: [runbook item 15](docs/launch-runbook.md#15-vercel-pro).
- **Railway backups and a restore drill**, before real creators' data is in production. Check whether Railway Hobby keeps restorable Postgres backups; if it doesn't, E6 (below) is needed first. Steps: [runbook item 16](docs/launch-runbook.md#16-railway-backups-and-restore-drill).

## Accounts (owner)

- **Two-factor login** on Meta (business portfolio and developer account), Paddle, Doppler (most important: it holds every secret), Vercel, Railway, GitHub, Clerk, Sentry, PostHog, Razorpay, Google and the registrar. Keep the recovery codes in a password manager, and make sure the co-founder can get in.
- **Domain (A9):** turn on auto-renew and the transfer lock for `dealdock.io` (expires 25 Oct 2027, renews at about ₹7,259).
- **Old Vercel project:** disconnect or delete `dealdock-app-web` in `infinitys-projects`, which posts a failing check on every PR. First confirm it doesn't serve `app.dealdock.io`.
- Optional: a stricter Sentry "every new issue" alert if the high-priority alert proves too quiet.

## Engineering

- [ ] **E6** Nightly database dump stored off the host. Needed before real creators if Railway Hobby has no restorable backup.
- [ ] Stale first-invoice claim sweep that reconciles by `requestKey`. **In review: #20.** Paddle has no client `Idempotency-Key`, so #20 drops the header and finds the transaction by `custom_data.requestKey` instead. Left after merge: check the Razorpay and Paddle lookups against each rail's sandbox once.
- [ ] Hide flagged UI until flags load (invoice buttons flash before `/dashboard` answers while the flag is off). **In review: #19.**
- [ ] Clerk: an expired session after Meta's login didn't recover through the server-side handshake. The in-app `/sign-in` covers it. **In review: #21** (logs `x-clerk-auth-reason` on every Clerk redirect, `@clerk/nextjs` 6.39.12). After merge, read that log line the next time it happens.
- [ ] Clerk advisory [GHSA-wpqf-h9rq-rg73](https://github.com/clerk/javascript/security/advisories/GHSA-wpqf-h9rq-rg73) in the API: `@clerk/backend` 1.34.0 is in the affected range, and the fix needs a major bump to 2.x. Only exploitable if the Clerk instance issues OIDC ID tokens (an OAuth application using Clerk as the identity provider), which DealDock doesn't today. Do it before adding one.
- [ ] Remove each feature flag once its feature is fully live in production (AGENTS.md "Feature flags"). The trigger for each is listed with its item: invoices after the CA sign-off, the `META_*` flags after Meta's reviews.
- [ ] Previously learned influence after a sample is excluded. **In review: #22** ("Rebuild style" in Voice Studio resets learned rules and the card, and re-measures from the replies kept). Possible follow-up: replay the stored `Draft.editSignals`, so edit habits come back at once instead of with later sends.
- [ ] Hosting files (Dockerfiles, compose, Caddy, backup cron), only if moving to a VPS.

## Speaking voice (off; all of these before any creator uses it)

The first four are in review as **#23**.

- [ ] **Consent ownership:** map the person authorized to grant writing or speaking consent to the particular creator account. An organization role alone isn't enough. #23 adds `IgAccount.consentSeatId` and enforces it. Left: an in-app way to name that person (today only `setAccountConsentSeat`, with no route or UI). Until then, agency (roster) workspaces can't turn on speaking voice, and their writing consent stays the owner's call.
- [ ] **Speaking-voice deletion:** keep vendor voice ids until deletion succeeds; use durable, retryable deletion when a voice is replaced or withdrawn. Done in #23. Left: an alert for rows stuck as `provider_unconfigured`, and a voice cloned just before an API crash is never recorded for deletion.
- [ ] **Audio approval:** bind approval to the exact previewed clip, text and voice revision, and prevent duplicate synthesis. Done in #23.
- [ ] **Synthetic-audio disclosure:** India's IT Rules have required a "prominently prefixed audio disclosure" since 20 February 2026. #23 speaks the prefix in the clip (Hindi for Devanagari replies, English otherwise) and fails the send without it. Left: legal review of the wording (and a native speaker for the Hindi), and whether disclosure should be required outside India too. See [the workflow review](docs/workflow-and-functionality-review-2026-11-04.md).
- [ ] **Speech provider and rights:** account-specific consent and rights, processor terms, deletion proof, listening tests per language, and real Meta audio delivery.

## Learn from the pilot

- [ ] Time to first useful draft and first confirmed sale, with creators on real phones and networks.
- [ ] Large-inbox latency and memory; move from full cursor scans to server-filtered incremental lists when needed.
- [ ] Quiet hours: notifications are suppressed, not deferred, and there's no weekly digest. Check that matches what creators expect.
- [ ] Learning quality and authorship ambiguity: outbound messages don't identify which person wrote them.
- [ ] Audio-only review navigation, transcript fallback and expired-media recovery, before promising full incoming-audio support.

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
