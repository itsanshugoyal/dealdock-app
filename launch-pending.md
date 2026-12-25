# Launch pending

Only what blocks launch. Launch is the private pilot first: Instagram DMs and Gmail, text replies, creators onboarded personally (added as Instagram Testers; Gmail on Google's unverified tier, up to 100 users). Public signup follows once Meta grants Advanced Access and Google verifies the Gmail scopes. Everything optional, later or waiting on a trigger is in [pending.md](pending.md). Step-by-step instructions for every item: [docs/launch-runbook.md](docs/launch-runbook.md). Updated 25 December 2026, checked against the live dashboards.

## 1. Before the first creator uses production

1. **Rest of the real DM test.** The [24 December live test](docs/e2e-live-test-2026-12-24.md) covered DMs in, sorting, drafts and replies between the owner's two accounts. On 25 December a DM from @infinity_.1, which has no role on the app, arrived in about a minute with a good draft. It came through the two-minute sync, with no webhook call seen, so treat webhooks for people without a role as unproven until the app is Live. An approved reply to it was sent the same day. Left: disconnect and reconnect (only with the Facebook login that manages @goldfish.exe_ signed in; the one in the DealDockAI Chrome profile can't see that account). Record it as the App Review rehearsal. While it runs, check that the DM shows as one Sentry trace from web to worker, and note the answers to the Unified Login questions in [pending.md](pending.md#meta-after-advanced-access).
2. **Sign-in and team flows** on `app.dealdock.io`: sign up, sign in with Google and with email and password, invite a teammate, sign out. Clerk production already uses DealDock's own Google OAuth client and has email/password on (checked 7 Dec).
3. **Razorpay live (A8).** The dashboard settings are done (see below). Left: one real ₹4,000 charge and refund; no plan has a subscription yet.
4. **Push notifications** on a real iPhone and a real Android phone.
5. **Export and deletion drill:** one account export (Settings → Your data → Download everything) and one account deletion, checked after its 7 days.
6. **Blind 50-draft review.** Both founders blind-score 50 real drafts from the production model (OpenAI `gpt-6-luna` at high effort, Groq fallback). At least 70% rated A or B, scores recorded.
7. **Marketing site:** the privacy policy now names Sentry and PostHog (live 25 December). Left: take Groq out of it once the fallback is off in production.

## 2. Gmail

The site sells "Instagram DMs and Gmail in one inbox" on every plan, but production has no Google keys, so onboarding skips the Gmail step and Settings hides it. Started on 25 December in the deltaod Google account, which also holds `DealDock Sign-in`: the project `DealDock Gmail` (`dealdock-gmail`) exists and the Gmail API is on (step 1 below). The consent screen form is filled in but not created: the owner has to agree to Google's API user data policy first. Until this is done, a creator who signed up for Gmail can't connect it.

**Set up now (about an hour):**

1. A new Google Cloud project for Gmail only, not the one holding Clerk's sign-in client, so the Gmail review never touches sign-in. Enable the **Gmail API**.
2. OAuth consent screen: app name DealDock, support email `hello@dealdock.io`, authorized domain `dealdock.io`, privacy and terms links. Scopes `openid`, `email`, `gmail.readonly`, `gmail.send`. Publishing status **In production** (unverified): up to 100 users, who click through a "Google hasn't verified this app" screen. Not Testing mode, where sign-ins expire every 7 days.
3. Web OAuth client with redirect URI `https://api.dealdock.io/email/callback`.
4. Doppler `prd_api` only: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`. The worker refuses to start with Google keys. The API picks them up on its next deploy, and the Gmail step and Settings section appear on their own.
5. Test: a real inbox connects in onboarding, the last 30 days sync, an approved reply goes out as a threaded Gmail reply, and disconnecting stops syncing.

**Start now, takes 4–8 weeks: Google verification of the restricted scopes.** Needed before the 100th Gmail user and for public signup, and it removes the warning screen. It covers brand verification (the Search Console record exists), a demo video, the privacy policy's Limited Use statement (already on dealdock.io/privacy) and the annual CASA security assessment from an approved lab (about $540–1,800 a year depending on the lab; alternatives in [pending.md](pending.md#gmail-extras)). If it stalls, the fallback is in [pending.md](pending.md#gmail-extras).

## 3. Creators outside India: Paddle (A8b)

`app.dealdock.io` is approved. On 12 Dec the live setup re-run set the default payment link to `https://app.dealdock.io/pay`, and found the existing product, prices, webhook and client token; Doppler `prd_api`, `prd_worker` and `prd_web` match. Left:

1. **Payout details:** submitted on 25 December (wire, $100 threshold). Wait for Paddle to accept them.
2. One real checkout through `/pay` from a non-INR workspace, then refund it. The webhook marks the subscription active.

## 4. Public signup: Meta App Review (start now, takes weeks)

Business Verification is approved (7 Dec). Until App Review passes, only accounts with a role on the app can connect (Instagram Testers, cap 500). On 25 December: Tech Provider accepted; `ads_management`, `ads_read` and `instagram_content_publish` removed; the submission draft holds the permission texts, service providers and reviewer steps. Not submitted. What's left, in order, is at the top of [docs/meta-app-review-answers.md](docs/meta-app-review-answers.md).

0. **Before recording:** the comment reader and unsent messages went to `main` on 25 December; once they are deployed, turn on `META_COMMENTS_ENABLED`, and take the Groq fallback (`AI_FALLBACK_PROVIDER`) out of production, since the form doesn't list Groq.
1. **Screencasts, one per permission:** under 3 minutes each, English captions. Connect @dealdock.io (on Meta's screen, choose the Deal Dock Facebook account), DM arrives, edit the draft, Approve & Send, reply in Instagram, disconnect. Say on camera that nothing sends automatically.
2. **Reviewer access:** the login and its workspace exist, and Clerk's "App review account" is on for it (25 December). @dealdock.io is connected there. The login works in a private window with only the password (25 December). Left: save the keyword PRICE once comments are on. Steps: [the review answers](docs/meta-app-review-answers.md#state-of-the-form-25-december).
3. **Submit** (the owner presses it). The agreements are ticked and the legal questions answered. The draft asks for `instagram_basic`, `instagram_manage_messages` and `instagram_manage_comments`. Insights go in a second round.
4. **Access Verification (Tech Provider)** questionnaire. Subprocessors as in [docs/meta-app-review.md](docs/meta-app-review.md) §4 and the privacy policy: for Meta data these are OpenAI, Railway and Doppler.
5. **A7b, after the screencast:** remove DealDock from the tester's Instagram and request deletion. The account shows as disconnected and the status page reads "deleted". Reconnect afterwards.
6. **On approval:** set `META_ADVANCED_ACCESS_ENABLED="true"` in production, so onboarding drops the tester step.

## 5. While the pilot runs

- Add each pilot creator as an Instagram Tester within a day of their email (App roles → Roles → Add people → Instagram Tester).
- On every `BillingNeedsManualCheck` alert: look the org up in the rail's dashboard, then save the subscription or clear `firstInvoiceRequestedAt` ([runbook item 14](docs/launch-runbook.md#14-when-a-billingneedsmanualcheck-email-arrives-ongoing)). Once #20 is deployed, the hourly sweep settles most of these itself, and the alert fires only when it can't.

## Done and verified

- **25 Dec, later:** the API's OpenAI key is fixed: redeployed, a redraft returned 200, and no "main AI provider failed" lines. The website platform is added to the Meta app.
- **25 Dec:** Razorpay live settings: webhook enabled with 7 events, the three plans, UPI Autopay and card mandates active, international cards unavailable. Alerts reach the inbox: Sentry issue emails (7, 8, 22 and 24 Dec) and UptimeRobot's DOWN and UP emails for a real outage. That outage was Railway's trial expiring: the API was down from 22 Dec 21:07 to 23 Dec 23:01 UTC. Railway is now on the paid Hobby plan. API and worker run the latest `main` (`10f81e0`), and both cron monitors are healthy.
- **12 Dec:** Paddle approved `app.dealdock.io`; default payment link set; Doppler matches Paddle live. Production checked: API ready, worker consuming, no new Sentry errors since the outage except one Meta timeout in the 8 Dec backfill that the next run absorbed.
- **7 Dec:** worker outage fixed (#16), api and worker online. Clerk production: Google sign-in on DealDock's own OAuth client, email/password on. Paddle live account and key. First invoice 30 days after the first Instagram connect (E7). Meta Business Verification, app settings, callbacks, webhook, first tester. Sentry alert limited to production; cron monitors live.
- **29–30 Nov:** DNS, Clerk production, Doppler syncing to Railway and Vercel, migrations, Razorpay live keys and webhook signature check, Sentry and PostHog, UptimeRobot, invoices off in production. Production values per service: [docs/deploy-railway-vercel.md](docs/deploy-railway-vercel.md#9-production-settings-per-service).
