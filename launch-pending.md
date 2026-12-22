# Launch pending

Only what blocks launch. Launch is the private pilot first: Instagram DMs and Gmail, text replies, creators onboarded personally (added as Instagram Testers; Gmail on Google's unverified tier, up to 100 users). Public signup follows once Meta grants Advanced Access and Google verifies the Gmail scopes. Everything optional, later or waiting on a trigger is in [pending.md](pending.md). Step-by-step instructions for every item: [docs/launch-runbook.md](docs/launch-runbook.md). Updated 22 December 2026.

## 1. Before the first creator uses production

1. **Check the 22 December deploy.** Railway deploys `main` once CI passes. In Railway, confirm the api and worker deployments of PR #26 went live. In Doppler, check that no `FEATURE_*_ENABLED` is set to `"false"` except `FEATURE_INVOICES_ENABLED`, unless you mean to keep that feature off.
2. **One real DM end to end on production.** With the Instagram tester on `app.dealdock.io` ("Log in with Instagram"): DM in, sorted, draft, edit, Approve & Send, reply visible in Instagram, then disconnect and reconnect. Also send one DM from an account with no role on the app, to learn whether fans' DMs arrive while the app is in Development mode. Record it as the App Review rehearsal. While it runs, check that the DM shows as one Sentry trace from web to worker, and note the answers to the Unified Login questions in [pending.md](pending.md#meta-after-advanced-access).
3. **Sign-in and team flows** on `app.dealdock.io`: sign up, sign in with Google and with email and password, invite a teammate, sign out. Clerk production already uses DealDock's own Google OAuth client and has email/password on (checked 7 Dec).
4. **Razorpay live (A8).** In the live dashboard: the webhook points at `https://api.dealdock.io/webhooks/razorpay` with the subscription and payment events; Subscriptions, UPI Autopay and card e-mandates are on; international cards are off. Then one real ₹4,000 charge and refund.
5. **Push notifications** on a real iPhone and a real Android phone.
6. **Export and deletion drill:** one account export (Settings → Your data → Download everything) and one account deletion, checked after its 7 days.
7. **Blind 50-draft review.** Both founders blind-score 50 real drafts from the production model (OpenAI `gpt-6-luna` at high effort, Groq fallback). At least 70% rated A or B, scores recorded.
8. **Alerts reach you.** Production errors already arrive in Sentry (the 7 Dec outage, the 8 Dec timeout). Left: confirm Sentry's alert emails reached your inbox, and fire one UptimeRobot alert with a temporary failing monitor ([runbook item 3](docs/launch-runbook.md#3-alerts-actually-reach-you)).
9. **Marketing site:** merge branch `docs/privacy-monitoring` in the site repo (`itsanshugoyal/DealDock`). Checked 22 Dec: still unmerged, and the live privacy page doesn't name Sentry or PostHog yet. Once merged, the privacy policy names Sentry and PostHog and the app's analytics cookie, and `/data-deletion` says that removing DealDock in Instagram and requesting deletion deletes that account's data.

## 2. Before creators pay or their data is stored

Moved here from pending.md on 22 December: each has to happen before the first paying creator, so it blocks launch.

1. **Vercel Pro** on the account that serves `app.dealdock.io`: Vercel's free plan forbids commercial use. Set a spend limit at the same time ([runbook item 15](docs/launch-runbook.md#15-vercel-pro)).
2. **Railway backups and a restore drill.** Check whether Railway Hobby keeps restorable Postgres backups. If it doesn't, E6 (a nightly dump stored off the host, [pending.md](pending.md#engineering)) is needed first ([runbook item 16](docs/launch-runbook.md#16-railway-backups-and-restore-drill)).
3. **Two-factor login** on Meta (business portfolio and developer account), Paddle, Doppler (most important: it holds every secret), Vercel, Railway, GitHub, Clerk, Sentry, PostHog, Razorpay, Google and the registrar. Keep the recovery codes in a password manager, and make sure the co-founder can get in.
4. **Domain (A9):** turn on auto-renew and the transfer lock for `dealdock.io` (expires 25 Oct 2027, renews at about ₹7,259).

## 3. Gmail

The site sells "Instagram DMs and Gmail in one inbox" on every plan, but production has no Google keys, so onboarding skips the Gmail step and Settings hides it. Until this is done, a creator who signed up for Gmail can't connect it.

**Set up now (about an hour):**

1. A new Google Cloud project for Gmail only, not the one holding Clerk's sign-in client, so the Gmail review never touches sign-in. Enable the **Gmail API**.
2. OAuth consent screen: app name DealDock, support email `hello@dealdock.io`, authorized domain `dealdock.io`, privacy and terms links. Scopes `openid`, `email`, `gmail.readonly`, `gmail.send`. Publishing status **In production** (unverified): up to 100 users, who click through a "Google hasn't verified this app" screen. Not Testing mode, where sign-ins expire every 7 days.
3. Web OAuth client with redirect URI `https://api.dealdock.io/email/callback`.
4. Doppler `prd_api` only: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`. The worker refuses to start with Google keys. The API picks them up on its next deploy, and the Gmail step and Settings section appear on their own.
5. Test: a real inbox connects in onboarding, the last 30 days sync, an approved reply goes out as a threaded Gmail reply, and disconnecting stops syncing.

**Start now, takes 4–8 weeks: Google verification of the restricted scopes.** Needed before the 100th Gmail user and for public signup, and it removes the warning screen. It covers brand verification (the Search Console record exists), a demo video, the privacy policy's Limited Use statement (already on dealdock.io/privacy) and the annual CASA security assessment from an approved lab (about $540–1,800 a year depending on the lab; alternatives in [pending.md](pending.md#gmail-extras)). If it stalls, the fallback is in [pending.md](pending.md#gmail-extras).

## 4. Creators outside India: Paddle (A8b)

`app.dealdock.io` is approved. On 12 Dec the live setup re-run set the default payment link to `https://app.dealdock.io/pay`, and found the existing product, prices, webhook and client token; Doppler `prd_api`, `prd_worker` and `prd_web` match. Left:

1. Add payout details in Paddle (bank account for settlements).
2. One real checkout through `/pay` from a non-INR workspace, then refund it. The webhook marks the subscription active.

## 5. Public signup: Meta App Review (start now, takes weeks)

Business Verification is approved (7 Dec). Until App Review passes, only accounts with a role on the app can connect (Instagram Testers, cap 500).

1. **Screencast:** under 3 minutes, one take, English captions. Connect, DM arrives, edit the draft, Approve & Send, reply in Instagram, disconnect. Say on camera that nothing sends automatically.
2. **Reviewer access:** a reviewer login (email/password is already on) in a workspace that has finished onboarding with the test Instagram account connected, plus numbered reviewer instructions with screenshots.
3. **Submit** Advanced Access for `instagram_basic` and `instagram_manage_messages` only. Comments and insights go in a second round.
4. **Access Verification (Tech Provider)** questionnaire. Subprocessors as in [docs/meta-app-review.md](docs/meta-app-review.md) §4 and the privacy policy: OpenAI, Groq, Railway, Vercel, Clerk, Sentry, PostHog, and ElevenLabs only if voice is turned on.
5. **A7b, after the screencast:** remove DealDock from the tester's Instagram and request deletion. The account shows as disconnected and the status page reads "deleted". Reconnect afterwards.
6. **On approval:** set `META_ADVANCED_ACCESS_ENABLED="true"` in production, so onboarding drops the tester step.

## 6. While the pilot runs

- Add each pilot creator as an Instagram Tester within a day of their email (App roles → Roles → Add people → Instagram Tester).
- On every `BillingNeedsManualCheck` alert: look the org up in the rail's dashboard, then save the subscription or clear `firstInvoiceRequestedAt` ([runbook item 14](docs/launch-runbook.md#14-when-a-billingneedsmanualcheck-email-arrives-ongoing)). The hourly sweep from #20 settles most of these itself, and the alert fires only when it can't.
- Watch the 13 features that went on by default on 22 December, with pilot creators on real phones. [pending.md](pending.md#redesign-v2-built-on-by-default-since-22-december-except-two) lists what to check for each. If one misbehaves, set its env var to `"false"` in Doppler to turn it off.

## Done and verified

- **22 Dec:** #24, #25 and #26 merged. The export and the deletion drill now cover every workspace table, and a test fails if a new table is missed. No other site can show the app inside a frame. Pushes go out at any hour, and only the weekly summary waits for Monday morning. 13 redesign features are on by default. Production API answers healthy and ready (whether #26 is live yet is item 1.1).
- **12 Dec:** Paddle approved `app.dealdock.io`; default payment link set; Doppler matches Paddle live. Production checked: API ready, worker consuming, no new Sentry errors since the outage except one Meta timeout in the 8 Dec backfill that the next run absorbed.
- **7 Dec:** worker outage fixed (#16), api and worker online. Clerk production: Google sign-in on DealDock's own OAuth client, email/password on. Paddle live account and key. First invoice 30 days after the first Instagram connect (E7). Meta Business Verification, app settings, callbacks, webhook, first tester. Sentry alert limited to production; cron monitors live.
- **29–30 Nov:** DNS, Clerk production, Doppler syncing to Railway and Vercel, migrations, Razorpay live keys and webhook signature check, Sentry and PostHog, UptimeRobot, invoices off in production. Production values per service: [docs/deploy-railway-vercel.md](docs/deploy-railway-vercel.md#9-production-settings-per-service).
