# Launch pending

Only what blocks launch. Launch is the private pilot first: Instagram DMs and Gmail, text replies, creators onboarded personally (added as Instagram Testers; Gmail on Google's unverified tier, up to 100 users). Public signup follows once Meta grants Advanced Access and Google verifies the Gmail scopes. Everything optional, later or waiting on a trigger is in [pending.md](pending.md). Step-by-step instructions for every item: [docs/launch-runbook.md](docs/launch-runbook.md). Updated 25 December 2026, checked against the live dashboards.

## 1. Before the first creator uses production

1. **Private link tokens reach monitoring** (code fix). Links to a brand review, a shortlist or an invoice can appear, token included, in PostHog and Sentry, and brand reviews and shortlists are on. Details in [pending.md](pending.md#privacy-fixes-found-on-25-december).
2. **Sign-in and team flows** on `app.dealdock.io`: sign up, sign in with Google and with email and password, invite a teammate, sign out. Clerk production already uses DealDock's own Google OAuth client and has email/password on (checked 7 Dec).
3. **Razorpay live (A8).** The dashboard settings are done (see below). Left: one real ₹4,000 charge and refund; no plan has a subscription yet.
4. **Push notifications** on a real iPhone and a real Android phone.
5. **Export and deletion drill:** one account export (Settings → Your data → Download everything) and one account deletion, checked after its 7 days.
6. **Blind 50-draft review.** Both founders blind-score 50 real drafts from the production model (OpenAI `gpt-6-luna` at high effort). At least 70% rated A or B, scores recorded.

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

1. **Payout details:** submitted on 25 December (wire, $100 threshold). Wait for Paddle to accept them; no email about it by the afternoon of 25 December.
2. One real checkout through `/pay` from a non-INR workspace, then refund it. The webhook marks the subscription active.

## 4. Public signup: Meta App Review (submitted, waiting for Meta)

Business Verification is approved (7 Dec). Until App Review passes, only accounts with a role on the app can connect (Instagram Testers, cap 500). On 25 December: Tech Provider accepted; `ads_management`, `ads_read` and `instagram_content_publish` removed; the owner submitted the review, and Meta shows "Review in progress" (most take up to 20 days, so about 14 January 2027). The state of the form is at the top of [docs/meta-app-review-answers.md](docs/meta-app-review-answers.md).

1. **Wait for Meta, and watch for its questions** (Alert Inbox in the app dashboard, and email). Until it decides, don't change the reviewer's password, publish the app or change its settings. The submission asks for `instagram_basic`, `instagram_manage_messages` and `instagram_manage_comments`. Insights go in a second round.
2. **A7b, after the decision:** remove DealDock from the tester's Instagram and request deletion. The account shows as disconnected and the status page reads "deleted". Reconnect afterwards.
3. **On approval:** switch the Meta app to Live, and check that a DM from someone with no role on the app arrives by webhook (on 25 December it came through the two-minute sync). Onboarding's tester step is already hidden (`META_ADVANCED_ACCESS_ENABLED` is on in production since 25 December), so until then tell each pilot creator yourself to accept the Instagram Tester invite before connecting.

## 5. While the pilot runs

- Add each pilot creator as an Instagram Tester within a day of their email (App roles → Roles → Add people → Instagram Tester).
- On every `BillingNeedsManualCheck` alert: look the org up in the rail's dashboard, then save the subscription or clear `firstInvoiceRequestedAt` ([runbook item 14](docs/launch-runbook.md#14-when-a-billingneedsmanualcheck-email-arrives-ongoing)). The hourly sweep (#20) settles most of these itself, and the alert fires only when it can't.

## Done and verified

- **25 Dec, Meta review:** submitted by the owner. Real DM test finished: DMs in, a draft, an approved reply, an unsent message erased, a keyword comment with its private reply, and disconnect and reconnect (@dealdock.io). Not checked: that one DM shows as a single Sentry trace from web to worker. dealdock.io/privacy names OpenAI and no longer Groq. Meta's Verification page asks only for Business Verification, which is approved; it shows no Access Verification questionnaire, so that item is dropped unless Meta asks.
- **25 Dec, later:** the API's OpenAI key is fixed: redeployed, a redraft returned 200, and no "main AI provider failed" lines. The website platform is added to the Meta app.
- **25 Dec:** Razorpay live settings: webhook enabled with 7 events, the three plans, UPI Autopay and card mandates active, international cards unavailable. Alerts reach the inbox: Sentry issue emails (7, 8, 22 and 24 Dec) and UptimeRobot's DOWN and UP emails for a real outage. That outage was Railway's trial expiring: the API was down from 22 Dec 21:07 to 23 Dec 23:01 UTC. Railway is now on the paid Hobby plan. API and worker run the latest `main` (`10f81e0`), and both cron monitors are healthy.
- **12 Dec:** Paddle approved `app.dealdock.io`; default payment link set; Doppler matches Paddle live. Production checked: API ready, worker consuming, no new Sentry errors since the outage except one Meta timeout in the 8 Dec backfill that the next run absorbed.
- **7 Dec:** worker outage fixed (#16), api and worker online. Clerk production: Google sign-in on DealDock's own OAuth client, email/password on. Paddle live account and key. First invoice 30 days after the first Instagram connect (E7). Meta Business Verification, app settings, callbacks, webhook, first tester. Sentry alert limited to production; cron monitors live.
- **29–30 Nov:** DNS, Clerk production, Doppler syncing to Railway and Vercel, migrations, Razorpay live keys and webhook signature check, Sentry and PostHog, UptimeRobot, invoices off in production. Production values per service: [docs/deploy-railway-vercel.md](docs/deploy-railway-vercel.md#9-production-settings-per-service).
