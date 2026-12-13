# Pending engineering and launch gates

Recorded 1 November 2026 from the [product audit](docs/ux-and-product-audit-2026-11-01.md). Local tests and demo walkthroughs do not establish live-provider readiness. The remaining work below is not implemented by the audit-hardening PR.

## Order of work (7 December)

Details are in the items named here.

**Rechecked 7 Dec (later the same day)** from the live endpoints and the founders' mailboxes (Gmail and hello@dealdock.io in Zoho). The project MCP servers in `.mcp.json` (Railway, Sentry, Clerk, Paddle, Razorpay) weren't connected for this check, so anything that only their dashboards show is still marked "confirm".

0. **Outage (found 7 Dec): fix merged, confirm the worker.** The worker crashed at ~03:40 IST 7 Dec and the api build failed at ~03:44 IST (Railway emails). The 7 Dec build replayed `@dealdock/db:build` from turbo's cache, so `prisma generate` never ran and both services crashed on `new PrismaClient`. Fix merged in #16 (a `postinstall` in `packages/db`). Since then: no further Railway crash or build-failure emails, and `api.dealdock.io/ready` answers 200 `{"status":"ready"}`. Left: confirm in Railway that the worker shows Active, and in Sentry that `nudge-tick` checks in again and `DEALDOCK-API-2` / `DEALDOCK-WORKER-1` stop recurring. Incoming DMs held in the outbox during the outage should then be classified and drafted.
1. **Now: one real DM end to end on production** with the Instagram tester: connect on `app.dealdock.io` (choose "Log in with Instagram"), DM it, check the draft, Approve & Send, see the reply in Instagram, disconnect and reconnect. Also send one DM from an account with no role on the app, to learn whether fans' DMs arrive while the app is in Development mode. This also confirms the onboarding fix (E0) in production. Record it as the App Review rehearsal.
2. **Now: billing safety (both rails are live).**
   - ~~**E7**~~ done 7 Dec: first invoice 30 days after the first Instagram connect, as dealdock.io/refunds promises.
   - **Paddle (A8b):** ~~new live API key in Doppler `prd_api` and `prd_worker`~~ (7 Dec, synced to Railway). ~~Make `https://app.dealdock.io/` answer 200~~ (#17 is live: checked 7 Dec, the root answers 200 with the front page, `/welcome` 200, and robots.txt allows `/`, `/welcome`, `/pay`, `/sign-in` and `/sign-up`). Left: resubmit `app.dealdock.io` with the reviewer note (no newer Paddle review mail after the 10:06 IST failure, so it hasn't been resubmitted yet); then re-run `scripts/paddle-setup.mjs --env live` for the payment link; add payout details.
3. ~~**Doppler → Vercel sync.**~~ Resolved 7 Dec: the sync was back on (last synced 30 Nov 00:35 UTC) but the live build predated it. The 7 Dec deploy (#12, #13) has the PostHog key and Sentry DSN in its bundle.
4. **Meta App Review (Business Verification approved 7 Dec; not submitted yet, since there are no review emails in either mailbox):**
   - Screencast (under 3 min, one take): connect, DM arrives, edit draft, Approve & Send, reply in Instagram, disconnect; say on camera that nothing sends automatically.
   - Reviewer access: an email/password login in Clerk production (turn email/password on) and numbered reviewer instructions.
   - Submit Advanced Access for `instagram_basic` and `instagram_manage_messages` only; `instagram_manage_comments` (and insights, once added to the configuration) in a later round.
   - Access Verification (Tech Provider): data-handling questionnaire; subprocessors are OpenAI, Groq, Railway, Vercel, ElevenLabs, Sentry, PostHog (not Anthropic/Neon as in docs/meta-app-review.md §4).
   - A7b check: remove DealDock from the tester's Instagram once; the account shows disconnected and the status page reads "deleted".
5. **Right after the web redeploy:** the launch checks for Sentry, a single DM trace and an UptimeRobot alert (section 5); the Razorpay dashboard checks and the real ₹4,000 charge and refund (A8).
6. **Accounts and approvals (owner):**
   - **Clerk:** Google sign-in client (A6) and email/password sign-in.
   - **Policy pages:** the privacy policy names Sentry and PostHog (checked 7 Dec: dealdock.io/privacy mentions neither). A1b: `/data-deletion` still tells people to use a separate option to delete stored data after they remove DealDock in Instagram, which contradicts the deletion callback.
   - **Accounts:** two-factor login on Meta, Paddle, Doppler, Vercel, Railway; domain auto-renew (dealdock.io expires 2027-10-25) (A9); disconnect the old Vercel project.
   - **Reviews:** CA and legal.
   - **Gmail:** OAuth app (In production, unverified), `GOOGLE_*` in `prd_api`, then CASA.
7. **Before or around launch:** the section 5 checks (Clerk flows, push on real phones, backup-restore, export and deletion drills) and the blind 50-draft review.
8. **Engineering backlog:** E6 off-host dump; the stale first-invoice claim sweep (check by hand on every `BillingNeedsManualCheck` alert until then); consent ownership, automatic retry of speaking-voice vendor deletion, and audio approval; hide flagged UI until flags load. Checked in code on `main` 7 Dec: none of these is built yet.

Done 7 Dec: Udyam registration (UDYAM-OD-04-0064810, 27 Nov); **Meta Business Verification approved** (tester cap now 500); Meta app Basic settings (privacy, terms, data-deletion callback); Facebook Login for Business settings (redirect `https://api.dealdock.io/ig/callback`, deauthorize and data-deletion URLs, strict mode); login configuration 1869804781102896 trimmed to Instagram accounts only with `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments` (no ad accounts or ad tasks); Instagram webhook verified and subscribed; first Instagram Tester added; Paddle live account activated, live setup re-run (product, prices, webhook, client token match Doppler).

Verified 29–30 Nov from the live services: DNS (A2), Clerk production instance, Doppler → Railway sync, migrations applied, Razorpay live keys and webhook signature check, Paddle `live`, invoices off, UptimeRobot set up.

## Engineering — before enabling the affected feature

- [x] **Creator-specific business facts:** store and retrieve business summaries and price context per Instagram account. Test two creators with different offers so agency prompts cannot mix their facts. Built 5 November ("What you sell" per creator).
- [ ] **Consent ownership:** map the person authorized to grant writing/speaking consent to the particular creator account. An organization role alone is insufficient.
- [ ] **Speaking-voice deletion (partly built):** ~~retain vendor voice identifiers until deletion succeeds~~ (done: `revokeSpeakingVoice` keeps `externalVoiceId` until `settleVendorVoiceDeletion` confirms, and marks a failure `provider_delete_pending`). Left: durable, automatic retry. Today a failed vendor delete is retried only when someone revokes again or the account-deletion sweep runs (`listSpeakingVoicesToRevoke`); there is no worker job.
- [ ] **Audio approval:** bind approval to the exact previewed clip, text and voice revision, and prevent duplicate synthesis. Keep customer audio sending disabled until these controls and provider validation pass.
- [ ] **Synthetic-audio disclosure (engineering done; legal review still needed):** India’s IT Rules have required a “prominently prefixed audio disclosure” on synthetic audio since 20 February 2026. ~~Add a spoken prefix to the clip itself~~: done, the send route synthesises `withSpokenDisclosure(text)`, so the disclosure is part of the audio and can't be lost on its own (`apps/api/src/routes/threads.ts`), and it can't be turned off for INR workspaces (`disclosure_required`). Left: legal review before any Indian creator uses speaking voice. See [the workflow review](docs/workflow-and-functionality-review-2026-11-04.md).
- [ ] **Invoices flag (`FEATURE_INVOICES_ENABLED`):** set it to `"false"` in production until a chartered accountant signs off on the GST/VAT invoices. Once they're approved and live, remove the flag from the registry, the routes and the web (see AGENTS.md "Feature flags").
- [ ] **Previously learned influence:** offer an explicit provenance-aware reset/rebuild after sample exclusion. Forward filtering and stale-result rejection are implemented; exclusion does not retrospectively erase existing rules or style-card influence.

## Owner/account-dependent gates

| Action | Owner | Acceptance evidence |
|---|---|---|
| Production AI is configured as OpenAI `gpt-6-luna` at high effort, with Groq as the fallback. Run the blind 50-draft review on it | Owner and co-founder | 7 Nov: the 258-case classification gate passes with the `2.4.0-course` prompt: 97.7% exact, spam 100%, course enquiry 96.4%, coaching 90.0%, uncertain-to-review 100%. Details in [the provider guide](docs/groq-provider.md). |
| Regenerate 50 real-model drafts and blind-score them independently | Both founders | At least 70% A/B ratings, with recorded scores. |
| Meta app review (Business Verification approved 7 Dec). Also request `instagram_manage_comments` (comment leads) and `instagram_manage_insights` (results for proof of results) (Unified Login names; `instagram_business_*` only for Instagram Login apps), each with Advanced Access, in this submission or a second one | Anshu/account owner | Approved permissions, confirmed callback/origins, real incoming message, approved reply and delivery receipt, disconnect/reconnect. Verify available history and Requests coverage. Until approval, only accounts with a role on the app work. |
| Verify Clerk organizations, invitations and roles | Anshu | Real account flows and correct deployed callback/origin configuration; deployed auth bypass remains unset. |
| Razorpay: test plans (Solo, Studio, Roster) and the webhook `https://api.dealdock.io/webhooks/razorpay`, then the same in live mode after approval. Paddle: apply now (policy pages live; submit `dealdock.io` and `app.dealdock.io`; describe DealDock as a deal inbox with replies you approve, never as automation). Then, per environment, create an API key, put it in `.env` as `PADDLE_API_KEY` and run `node --env-file=.env scripts/paddle-setup.mjs --env sandbox` (later `--env live` with the live key); it creates the product, the three USD prices, the webhook, the `/pay` payment link and the client token, and prints the Doppler values. Live: re-run after `app.dealdock.io` is approved so the payment link is set | Anshu | Charge, failure, cancellation and reconciliation checks; agreed pilot billing terms before charging. |
| Configure VAPID and verify installed-device notifications | Anshu | Delivery evidence on intended iOS/Android devices and understood quiet-hour behavior. |
| Validate optional speech provider and rights | Anshu/creator owner | Account-specific consent/rights, processor terms, deletion proof, language listening tests and actual Meta audio/disclosure delivery. No purchase is required by this task. |
| ~~Approve deployment separately~~ Deployed 28–29 Nov (Vercel, Railway, Railway Postgres and Redis); secrets, migrations, readiness and monitoring are checked in sections 3–5. Left: backup/restore (E6 and the launch-day drill) | Anshu | Secrets separation, migrations, backup/restore, readiness and monitoring checks. |
| ~~Inspect automatic Vercel preview failure on PR #2~~ Superseded: that check comes from the old Vercel project `dealdock-app-web`; disconnecting it (section 3) removes it | Vercel project owner | — |
| Create the Google OAuth app for Gmail and set its publishing status to In production (unverified): up to 100 users, who see a warning screen. Avoid Testing mode, where access expires every 7 days. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI on the API | Anshu | A real inbox connects, the first 30-day sync lands, a reply sends as a threaded Gmail reply after approval, and a disconnect stops syncing. |
| Start Google verification for the restricted Gmail scopes now: brand verification, Search Console, a demo video and the annual CASA assessment from an approved lab (about $500–900 a year; 4–8 weeks in total) | Anshu | Verified consent screen; assessment letter on file. |
| Optional near-real-time Gmail: a Pub/Sub topic with Gmail push permission; set GMAIL_PUBSUB_TOPIC and GMAIL_PUBSUB_VERIFICATION_TOKEN | Anshu | New mail appears within a minute; with push off, the 2-minute poll still syncs. |
| Send an invoice PDF as an Instagram file message on a real account (needs PUBLIC_API_URL on https) | Anshu | The brand receives the PDF; a refusal returns the hint and the PDF downloads. |
| Run the deals and invoice integration suites on a real Postgres (row locks and races; the local run used single-session embedded Postgres) | Engineering | Deals, invoices and off-platform suites pass on Postgres with concurrency. |

## Go-live checklist (updated 22 November)

Order, DNS values and vendor details are in [the go-live guide](docs/go-live-2026-11-07.md). Launch is the private pilot: Instagram only, text replies, creators onboarded personally and added as Instagram testers until Meta approves.

### 1. Start now: the long waits, and how each is kept off the critical path

| Item | Typical wait | Mitigation |
|---|---|---|
| ~~Meta Business Verification~~ approved 7 Dec | done | Tester cap is now 500. `META_*` flags stay off until App Review. |
| Meta App Review (messages, comments, insights) | weeks | Same tester route. Needed only for public signup. |
| ~~Razorpay KYC → live mode~~ approved 28 Nov | done | Billing starts on day 7. The scheduler skips any rail that isn't configured. |
| Paddle account + domain approval: ~~account and `dealdock.io`~~ live 7 Dec; `app.dealdock.io` declined three times on 7 Dec, root fixed in #17, to resubmit | 5–7 business days, may decline | Non-INR workspaces wait until `app.dealdock.io` is approved. Fallback: Dodo Payments. |
| Google verification + CASA | 4–8 weeks, ~$500/yr | Gmail is off while `GOOGLE_*` is unset; launch on the unverified 100-user tier. |
| Chartered accountant review of invoices | days–weeks | `FEATURE_INVOICES_ENABLED=false` in production until sign-off. |
| Legal review of the privacy policy | days–weeks | Publish a careful draft, swap in the reviewed text. Speaking voice stays off. |
| DNS propagation | up to 72 hours | Add records on day 1. |

### 2. Engineering

- [x] **E0 (merged in #11, 29 Nov; confirm on `app.dealdock.io`)** Onboarding "Where do you get paid?" answered 500 for everyone: `provisionOrganization` took its advisory lock with `$queryRaw`, and Prisma can't read the lock's `void` result (P2010), so the transaction always failed. Fixed 29 Nov with `$executeRaw` (`packages/db/src/repos/orgs.ts`), with a new integration test that reproduces the production error on the old line and passes on the fix. **Commit and deploy, then finish onboarding on `app.dealdock.io`.**
- [x] **E1** Feature build committed (`73cbceb`, 21 Nov) and pushed.
- [x] **E2** (merged in #11, 29 Nov) CI green on the branch: commit today's changes and push (29 Nov adds: monitoring, the E0 fix, `.mcp.json`, `docs/tooling.md`). Production deploys from this branch. Locally (22 Nov): typecheck, lint, safety, 965 unit tests, `npm audit` (0), migrations + drift check and all 106 DB integration tests pass. The Redis-backed integration gate and the browser tests run only in CI.
- [x] **E3** Billing scheduler: skips unconfigured rails, releases the claim only on a definite rail refusal (ambiguous failures log `NEEDS MANUAL CHECK`), one org's failure no longer stops the tick, unpaid Paddle checkouts cancel via their transaction.
- [x] **E4** Feature-flag registry (`packages/core/src/feature-flags.ts`, see AGENTS.md) with `invoices` behind it.
- [x] Paddle checkout: `/pay` page and `scripts/paddle-setup.mjs`.
- [x] **E5** Sentry SDK in web, API and worker, with traces carried through the outbox and BullMQ, DM-safe scrubbing, and `BillingNeedsManualCheck` reported at fatal level (29 Nov). PostHog analytics in the web. See [docs/tooling.md](docs/tooling.md). Done 29 Nov: a local test error reached Sentry with its DM text stripped; the `BillingNeedsManualCheck` alert (emails team `delta`, at most every 5 min) is active; `SENTRY_AUTH_TOKEN` is in `prd_web` for Vercel source maps. Needs the deploy (E2) to send anything from production.
- [x] **E5b** (7 Dec) `BillingNeedsManualCheck` alert limited to `production`. Sentry created a "high priority issues" email alert in all three projects, and the `graph-backfill` and `nudge-tick` cron monitors exist and raise high-priority issues on failure, which is how the 7 Dec outage showed up. Optional: a stricter "every new issue" alert if high-priority alone proves too quiet.
- [x] **E5c** PostHog project key (`phc_…`, project 776580, US) and `NEXT_PUBLIC_POSTHOG_HOST` in Doppler `prd_web` and `dev_web` (29 Nov). Both are inlined at build time, so analytics starts with the next web build. Keep the personal key (`phx_…`) out of any `NEXT_PUBLIC_` variable.
- [ ] **E6** Nightly database dump stored off the host. *Deferred.*
- [x] **E7 (before any real charge; done 7 Dec: the clock starts at the first Instagram connect in `connectGraphAccount`, `FREE_DAYS = 30` in `repos/billing.ts`, a reconnect never restarts it)** First invoice timing: dealdock.io/refunds promises "your first 30 days are free, counted from the day you connect Instagram", but the scheduler raises the first invoice after 7 days of active use (`gateDays = 7` in `packages/db/src/repos/billing.ts`, `listSubscriptionsDueFirstInvoice` and `claimFirstInvoice`). Decided 7 Dec: no billing on day 7; align the code (and its tests) with the published 30 days, counted from the Instagram connect.
- [ ] Billing manual check until a stale-claim sweep exists: on `NEEDS MANUAL CHECK`, look the org up in the rail dashboard, then save the subscription or clear `firstInvoiceRequestedAt`. Confirm Paddle honours `Idempotency-Key`.
- [ ] Hosting files for the chosen host (only if a VPS: Dockerfiles, compose, Caddy, backup cron).

### 3. Accounts and hosting (owner)

- [ ] **A1** Policy pages on dealdock.io, linked in the footer: ~~Terms, Privacy, Data deletion, Refunds, Delivery, Contact, Pricing~~ (checked 7 Dec: all answer 200 and are linked from the home page), Features (`/features` answers 404 and the home page has no Features link; fine if Paddle doesn't ask for it). Left: the privacy policy names Sentry and PostHog. Prompt: [docs/policy-pages-prompt.md](docs/policy-pages-prompt.md).
- [ ] **A1b** (checked 7 Dec: not done; the page says removing DealDock in Instagram only stops new data and points to a separate option to delete stored data) On `/data-deletion` (dealdock.io), say that removing DealDock in Instagram (Settings → Apps and websites) deletes that account's data within 30 days, usually within a day; Meta shows people a status link with a confirmation code. This matches `/meta/data-deletion/status`.
- [x] **Hosting decided (22 Nov):** web on the marketing site's Vercel account (free now, Pro before the first creator pays), API/worker/Postgres/Redis on Railway Hobby in Singapore. Step-by-step: [docs/deploy-railway-vercel.md](docs/deploy-railway-vercel.md). Production secrets generated in `.env.production.secrets.local` (gitignored).
- [ ] **Instagram Unified Login (built 22 Nov, `META_UNIFIED_LOGIN_ENABLED`):** new Meta apps only offer Unified Login, so production sets the flag, `META_LOGIN_CONFIG_ID` and the Meta app's App ID/secret. Answer on a live account: is `/me/assigned_instagram_accounts` empty when app and account share a portfolio (the `debug_token` fallback then applies); is `expires_in` absent for "never" tokens and does the exchange need `redirect_uri`; do echoes (`is_echo`) arrive; is the comment id `comment_id` or `id`; do `/{ig-id}/conversations`, attachment shapes and `from` ids match; do audio and PDF sends work on graph.facebook.com; does HUMAN_AGENT work once approved; are webhooks signed with the Meta App secret; are the insight metric names valid there; what `X-Business-Use-Case-Usage` looks like for sends. Remove the flag once Instagram Login is no longer used.
- [ ] **Instagram open access (`META_ADVANCED_ACCESS_ENABLED`, built 22 Nov):** while Meta Advanced Access is pending, onboarding asks each creator to email their Instagram username to hello@dealdock.io; add them as an Instagram Tester in the Meta app within a day (also under Unified Login: the configuration is "Instagram Login Compatible" and Meta's setup page asks for this role; someone who logs in through Facebook needs that Facebook account under Testers instead). Simulated Meta test users are suspended, so testing uses real accounts. Once Meta approves, set the flag to `"true"` in production, then remove it from the registry and the onboarding Connect step.
- [x] **Meta deauthorize and data-deletion callbacks** (built 28 Nov; tested locally end to end, 4 DB + 8 API tests): enter `https://api.dealdock.io/meta/deauthorize` and `https://api.dealdock.io/meta/data-deletion` in the Meta app ([docs/meta-app-review.md](docs/meta-app-review.md) §2), deploy with the `202611280001_meta_data_deletion` migration, then remove DealDock from a tester's Instagram once to confirm which id `signed_request` carries (Instagram Login and Unified Login).
- [ ] Disconnect or delete the old Vercel project (`dealdock-app-web` in `infinitys-projects`); it posts a failing check on every PR.
- [x] **A2** DNS (checked 30 Nov): `app` and `api` resolve; Clerk's `clerk`, `accounts`, `clkmail` and both DKIM CNAMEs point at Clerk; Search Console TXT present; `_dmarc` present (`p=none`); exactly one SPF record (Zoho).
- [x] **A3/A4** Hosting up: web at `app.dealdock.io`, API at `api.dealdock.io`, worker, Postgres (point-in-time restore or the E6 dump) and Redis (AOF on), all in Singapore or India. *(28 Nov: `api.dealdock.io/ready` 200, web up at `app.dealdock.io`.)*
- [x] **A5** Doppler syncing `prd_web`, `prd_api` and `prd_worker` with every value in section 4. *(28 Nov: synced to Railway and Vercel; every value below present.)*
- [ ] **A6** Clerk production: ~~domain `dealdock.io`, allowed subdomain `app.dealdock.io`~~ (30 Nov: `pk_live_` key in `prd_web`; a signed-out visit to `app.dealdock.io` redirects to `accounts.dealdock.io/sign-in`). Left: Google sign-in with its own OAuth client (not checked from here). 7 Dec: sign-in and sign-up now use the app's own `/sign-in` and `/sign-up` (a new account had landed on dealdock.io, and returning from Meta's login after the 60-second session token expired looped between the app and `accounts.dealdock.io`). Open: the server-side session refresh (Clerk handshake) didn't recover that expired session; the in-app page now covers it, but check the `x-clerk-auth-reason` header on such a redirect, and try `@clerk/nextjs` 6.39.11.
- [x] **A7** Meta app (7 Dec): callback `https://api.dealdock.io/ig/callback`, webhook URL and verify token, first Instagram tester added. Keep adding each pilot creator as an Instagram tester (App roles → Roles → Add people → Instagram Tester).
- [ ] **A7b** (7 Dec: both URLs entered under Facebook Login for Business settings, data-deletion callback also in Settings → Basic; left: the remove-app check below) Meta app callbacks (the migration `202611280001_meta_data_deletion` is live: Railway's 29 Nov deploy log shows 11 migrations, none pending): **Deauthorize callback URL** `https://api.dealdock.io/meta/deauthorize` and **Data deletion request URL** `https://api.dealdock.io/meta/data-deletion`. Instagram Login: Instagram → API setup with Instagram login → Business login settings. Unified Login: Facebook Login for Business settings and Settings → Basic. Then remove DealDock from a tester's Instagram once and check the account shows as disconnected and the status page reads "deleted".
- [ ] **A8** Razorpay live (checked 30 Nov): `rzp_live_` keys, the three plan ids and the webhook secret are in Doppler `prd_api` (the worker has all but the webhook secret, which it doesn't use) and synced to Railway; `https://api.dealdock.io/webhooks/razorpay` answers and rejects unsigned calls (401). Sandbox testing stays local ([docs/local-sandbox.md](docs/local-sandbox.md)). Left, in the Razorpay live dashboard: the webhook points at `https://api.dealdock.io/webhooks/razorpay` with the subscription and payment events; Subscriptions, UPI Autopay and card e-mandates are enabled; international cards are off. Then one real ₹4,000 charge and refund. Needs E0/E2 deployed first, since no workspace can be created until then.
- [ ] **A8b** Paddle (7 Dec: **live account activated**, checkout enabled for dealdock.io; payout details not added yet. A new live API key (in `.env.live.local`) works; the setup re-run confirmed product, prices, webhook and client token match Doppler. ~~Copy the new key into Doppler `prd_api` and `prd_worker`~~ (done 7 Dec, verified equal to the key file, synced to Railway). Left: get `app.dealdock.io` approved (only `dealdock.io` is; the first review, 7 Dec, failed because signed-out visitors to the app root got a 404 or the Clerk login page. The second, 7 Dec 03:01 IST, failed the same way after #12: the root still landed on a sign-in form, and robots.txt disallowed everything. Fixed in code: signed-out visitors to the root land on a public front page, `/welcome` (product, features, plans and payment, contact, Pricing/Terms/Privacy/Refunds/Contact links), robots.txt allows the public pages, and `/pay` renders without the app's navigation (#15). The third, 7 Dec 10:06 IST, failed with that live and reachable from outside India (DNS, TLS, bot user agents all fine). The one thing all three had in common: `https://app.dealdock.io/` itself never answered 200 (404, then redirects), while the approved `dealdock.io` does. Now the root serves the front page itself with a 200 (a rewrite, no redirect). After that deploys, resubmit with a note; if it fails again, ask Paddle support which check fails and offer a reviewer test account), then re-run `--env live` so the default payment link is set. 22 Nov: sandbox fully set up, values in `.env`; live set up except the payment link, values in `.env.live.local`, waiting on `app.dealdock.io` domain approval, then re-run `--env live`): sandbox account → API key → `node --env-file=.env scripts/paddle-setup.mjs --env sandbox` → values into Doppler dev/stg. Live account → verification and domain approval → the same with `--env live` → values into prd; re-run after `app.dealdock.io` is approved so the payment link is set.
- [ ] **A9** Monitoring: ~~Sentry projects~~ (29 Nov: `dealdock-web`, `dealdock-api`, `dealdock-worker` in org `delta-3o`, DSNs in Doppler and synced to Railway), ~~UptimeRobot on `app.dealdock.io` and `api.dealdock.io/ready`~~ (set up 29 Nov), two-factor login on every vendor and the registrar, domain auto-renew.
- [x] **A10** VAPID keys, generated once (`npx web-push generate-vapid-keys`). *(in `prd_worker` and `prd_web`.)*

### 4. Production settings, per service

- [x] **Web (`prd_web`):** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_API_URL=https://api.dealdock.io`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_DEALDOCK_DEMO_MODE=false`, `NEXT_PUBLIC_PADDLE_ENV`, `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` (both inlined at build time: rebuild after changing).
- [x] **API (`prd_api`):** `DATABASE_URL`, `REDIS_URL`, `CLERK_SECRET_KEY`, `WEB_APP_URL=https://app.dealdock.io`, `PUBLIC_API_URL=https://api.dealdock.io`, `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `IG_OAUTH_REDIRECT_URI=https://api.dealdock.io/ig/callback`, `TOKEN_ENCRYPTION_KEY` and `MEDIA_SIGNING_KEY` (API only; never rotate the encryption key casually), `AI_PROVIDER=openai`, `AI_FALLBACK_PROVIDER=groq`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENAI_REASONING_EFFORT=high`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_SOLO/STUDIO/ROSTER`, `PADDLE_ENV`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_SOLO/STUDIO/ROSTER`, `FEATURE_INVOICES_ENABLED=false`. Later: `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`, `GMAIL_PUBSUB_*`. Sentry DSNs set 29 Nov. *(all but the "Later" ones.)*
- [x] **Worker (`prd_worker`):** `DATABASE_URL`, `REDIS_URL`, the API's AI settings, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, the Razorpay keys and plan ids, `PADDLE_ENV`, `PADDLE_API_KEY`, `PADDLE_PRICE_*` (the billing scheduler runs here). **Never** Meta, Google or encryption keys: the worker refuses to start with them.
- [x] **Off or unset in production:** `META_COMMENTS_ENABLED`, `META_INSIGHTS_ENABLED`, `META_HUMAN_AGENT_ENABLED` (until Meta approves), `SPEECH_PROVIDER` (voice off). **Never set** `DEALDOCK_DISABLE_AUTH`, `DEALDOCK_DEV_ORG_ID`, `MOCK_WEBHOOK_SECRET`, `DEALDOCK_AI_MODE`, `DEALDOCK_API_URL`. *(checked 28 Nov.)*

### 5. Launch-day checks

- [x] `https://api.dealdock.io/ready` answers, the worker runs, migrations applied (`npm run db:migrate -w @dealdock/db`, never `db push` or the demo seed). *(29 Nov, from Railway: api and worker online, Postgres and Redis online, "No pending migrations to apply".)*
- [ ] Clerk sign-in, invite and sign-out on `app.dealdock.io`.
- [ ] One real Instagram account: DM in → sorted → draft → approved → delivered; disconnect and reconnect.
- [ ] Push notification on a real iPhone and a real Android phone.
- [ ] Backup-restore drill; data export and deletion drill.
- [ ] A production test error reaches Sentry (a local one did, 29 Nov; the 7 Dec outage showed production errors and cron failures do reach it); one DM shows as a single trace from web to worker; ~~an UptimeRobot alert fires~~ (test DOWN/UP alerts arrived by email 29 Nov; the November report covers `api.dealdock.io/ready`, `app.dealdock.io` and `dealdock.io`, 100%, 0 incidents).
- [ ] Paddle sandbox: open a `/pay?_ptxn=…` checkout and pay with a test card; the webhook marks the subscription active.
- [ ] Strongly recommended: both founders blind-score 50 real drafts (≥70% A/B).

### 6. After launch (optional)

- [ ] Meta approval → drop the tester step, open signup, turn on `META_COMMENTS_ENABLED` / `META_INSIGHTS_ENABLED`.
- [ ] Paddle `app.dealdock.io` approval → payment link set by `--env live`, non-INR billing open. (~~Live account and live keys~~: done 7 Dec.)
- [ ] CA sign-off → `FEATURE_INVOICES_ENABLED=true`, one live invoice PDF on Instagram, then remove the flag.
- [ ] Gmail: `GOOGLE_*` keys and one real-inbox test; CASA when nearing 100 users; Pub/Sub for instant mail.
- [ ] Reviewed privacy policy, naming Sentry (US) and PostHog (US) as subprocessors; off-host dump (E6) if not done before launch.
- [ ] Web shows invoice buttons briefly before `/dashboard` answers when the flag is off: hide flagged UI until flags load.
- [ ] Stale first-invoice claim sweep that reconciles by `requestKey`.
- [ ] Later channels: WhatsApp (about 3–5 weeks plus Meta approvals) and TikTok for creators outside India (about 3–4 weeks plus TikTok's reviews). Details in [the go-live guide](docs/go-live-2026-11-07.md#whatsapp-scopes-steps-effort-and-blockers).

## Private-pilot improvements

- [ ] Measure first useful draft and first confirmed sale with creators on actual phones/networks.
- [ ] Measure large-inbox latency/memory; move from complete cursor scans to server-filtered incremental lists with exact scoped aggregates when warranted.
- [ ] Validate quiet-hour expectations. Notifications are currently suppressed rather than deferred; no weekly digest scheduler exists.
- [ ] Evaluate learning quality and historical authorship ambiguity. Native outbound direction does not identify the individual author.
- [ ] Improve and validate audio-only review navigation, transcript fallback, and inaccessible/expired-media recovery before promising complete incoming-audio support.
- [ ] Onboarding asks for prices before the Leak Scan, because the estimate uses them. Moving prices after the reveal needs a cheap re-estimate of the scanned threads once prices are set.
- [ ] Docky follow-ups from the 12 December plan, not built yet: a morning brief notification and "Ask Docky" (both behind a flag), and the dealdock.io promises the app doesn't keep yet. (The draft's tone controls shipped on 13 December: four steering chips plus "Tell Docky what to change…".)
- [ ] Redesign v2 (docs/redesign/2026-12-13-redesign-v2-plan.md): all four phases are built (13 December), and phases 2 to 4 are off by default until reviewed. In demo mode, Settings → Previews turns each on in that browser only. Left for later:
  - Docky laughing for 1.5s after a send.
  - Celebrating on the deal sheet itself (Today celebrates for ten minutes after).
  - Real photos for creators in the sidebar.
  - Copying the new `concerned` face into the site's rig kit (dealdock.io `design-assets/docky`, `reference/moods.webp`) so the two stay in step.
  - Deliverable reminders (Deals): a push the day before a draft is due or a post goes live, as a worker notification job. It reminds the creator only and never messages the brand.
  - Docky's read suggesting "Set draft due" from the dates a brand named.
  - About you on Roster: each creator has their own; the workspace's answers don't act as defaults yet (the plan's "business-profile" pattern).
- [ ] **Redesign v2 flags.** Each one is turned on in production after its review, then removed from the registry, the routes and the web once it's fully out (AGENTS.md "Feature flags"):
  - [ ] `dealRead` (`FEATURE_DEAL_READ_ENABLED`): check the read on real brand messages and emails, especially budgets and the rate-card quote, before turning it on. The column (`Classification.dealRead`, migration `202612130001_deal_read`) stays empty while it's off.
  - [ ] `dealsWorkspace` (`FEATURE_DEALS_WORKSPACE_ENABLED`): try the deliverable statuses and the brief with a pilot creator on a phone.
  - [ ] `creatorKnowledge` (`FEATURE_CREATOR_KNOWLEDGE_ENABLED`): migration `202612130002_creator_knowledge` adds `IgAccount.knowledge`. Check that drafts use the facts and FAQ answers without inventing others, on the Claude and Groq pipelines, before turning it on.
  - [ ] `instagramProfileSync` (`FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED`): migration `202612140001_instagram_profile` adds `IgAccount.instagramProfile`, `instagramProfileFetchedAt` and `rateCardStats`. Connect a real pilot account and check the numbers against the Instagram app (engagement is likes and comments per recent post over followers), that a hidden like count is left out, and that the rate card shows them only after the creator turns them on. Audience demographics stay behind `insights` (App Review).
  - [ ] `brandReview` (`FEATURE_BRAND_REVIEW_ENABLED`): migration `202612140002_brand_review` adds `DeliverableReview`. Send a real draft link to a pilot brand and check, on their phone, that `/approve/<token>` opens without an account and shows no amounts, that "Ask for changes" counts a revision and an approval moves the deliverable, and that the public routes' limits (60 reads and 10 answers a minute per IP) see the brand's real IP behind the production proxy. Links last 30 days. Not built yet: the brand giving billing details (GSTIN, address) on the same page, which waits on the invoice sign-off, and results shown to the brand on the page once the post is live.

## After validation

Additional channels, semantic search, deeper agency analytics and database RLS remain demand-led work. Keep the first pilot text-first and personally onboarded; enable agency/audio promises only after their specific gates pass. Nothing auto-sends, and the worker must retain zero message-send capability.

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
