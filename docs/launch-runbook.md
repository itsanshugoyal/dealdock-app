# Launch runbook

Step-by-step instructions for every open item in [launch-pending.md](../launch-pending.md) and the owner items in [pending.md](../pending.md). Each item says who does it, roughly how long it takes, the exact steps, and how you know it's done. Written 12 December 2026.

Vendor dashboards rename their menus often. If a label below doesn't match exactly, look for the closest one. In-app labels (DealDock's own buttons) are taken from the code.

**Suggested order**

| When | Items |
|---|---|
| Today (about 1½ hours) | 1 Paddle payouts, 2 Razorpay settings, 3 alert tests, 4 Gmail setup |
| This week | 5 real DM test, 6 sign-in tests, 7 push, 8 payment tests, 9 export and deletion, 10 Meta App Review, 11 Google verification |
| Before the first creators | 12 blind draft review |
| Ongoing | 13 adding testers, 14 billing alerts |
| Not blocking launch | 15 Vercel Pro and 16 Railway backups (both before real creators), 17–23 |

---

## Part 1: Launch

### 1. Paddle: add payout details

*You, 15 minutes. Without this, Paddle collects payments but can't pay you.*

1. Open your bank's details for **receiving foreign payments in USD**. You need:
   - the account holder name exactly as the bank has it
   - the account number
   - the bank's name and branch address
   - the **SWIFT/BIC code** for inward remittances (ask the bank if it isn't printed anywhere; some banks route USD through a different SWIFT code than the branch's)
2. Sign in at [vendors.paddle.com](https://vendors.paddle.com) with the live account.
3. Left menu: **Business account → Payouts**, then **Payout settings** (or "Payout details").
4. Choose **Bank transfer** (wire), currency **USD**, and fill in the details from step 1. Save. Paddle may confirm by email or a code.
5. If Paddle asks for a tax form: as an Indian sole proprietor, it's normally the **W-8BEN** (individual, not W-8BEN-E). Use your PAN as the foreign tax id.
6. Tell your bank that these USD credits are **export of software services** and ask for an **e-FIRA** (or FIRC) for each one. Your CA will want these to show export income; ask the CA which purpose code to give the bank.

**Done when** Paddle shows the bank account under Payouts with no warning. Paddle pays out monthly once your balance passes its minimum.

### 2. Razorpay: live dashboard settings

*You, 20 minutes. Everything here is in **Live mode** (toggle at the top of the dashboard).*

1. Sign in at [dashboard.razorpay.com](https://dashboard.razorpay.com) and switch to **Live mode**.
2. **Webhook:** Account & Settings → **Webhooks** (under "Website and app settings").
   - There should be one with URL `https://api.dealdock.io/webhooks/razorpay`.
   - Open it. Under **Active events**, these seven must be ticked: `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`. Save.
   - **Don't change the secret.** It must equal `RAZORPAY_WEBHOOK_SECRET` in Doppler `prd_api`.
   - If the webhook doesn't exist: **Add new webhook**, same URL and events. For the secret, open Doppler → project `dealdock` → `prd_api` → `RAZORPAY_WEBHOOK_SECRET` → reveal → copy and paste it.
3. **Subscriptions:** left menu **Subscriptions → Plans**. You should see Solo, Studio and Roster. If the page asks you to activate Subscriptions instead, request it there.
4. **UPI AutoPay and card e-mandates:** Account & Settings → **Payment methods**. Check UPI shows AutoPay/recurring as enabled, and Cards shows recurring (e-mandate) enabled. If either is off or missing, raise a request with Razorpay support: *"Please enable UPI AutoPay and card recurring payments (e-mandate) for Subscriptions on our live account."*
5. **International cards:** Payment methods → **International payments** must be off. (Indian creators pay through Razorpay; everyone else goes through Paddle.)

**Done when** all five match. The real charge test is item 8.

### 3. Alerts actually reach you

*You, 15 minutes, mostly waiting.*

**Sentry:**
1. Search your inbox for **"Sentry"** around 7 December. You should have emails about `DEALDOCK-API-2`, `DEALDOCK-WORKER-1` or "Cron failure: nudge-tick" from the outage.
2. If you find them, Sentry is done.
3. If not: [sentry.io](https://sentry.io) → your avatar → **User Settings → Notifications** → make sure **Issue Alerts** is on and your email is verified. Then **Settings → Teams → delta** and check you're a member, because the alerts email that team.

**UptimeRobot:**
1. [dashboard.uptimerobot.com](https://dashboard.uptimerobot.com) → **New monitor**.
2. Type **HTTP(s)**, name `TEMP alert test`, URL `https://api.dealdock.io/uptime-alert-test`. That page doesn't exist, so it returns 404 and counts as down. Select your email as the alert contact. Create.
3. Within about 5–10 minutes you get a "Monitor is DOWN" email.
4. Delete the `TEMP alert test` monitor. Check the two real monitors (`app.dealdock.io` and `api.dealdock.io/ready`) are green.

### 4. Gmail: Google Cloud setup

*You, about an hour, then me. Production answers `email_not_configured` today, so the site sells Gmail that creators can't connect.*

**A. Pick the Google account that owns DealDock's Google projects.**
- Best: the account that already holds Clerk's Google sign-in client. To find it, sign in to [console.cloud.google.com](https://console.cloud.google.com) with each Google account you use. Open **APIs & Services → Credentials** in each project and look for the client id starting `473366092399-`. Your personal `itsanshugoyalgmail.com` doesn't have it.
- If you can't find it: create a Google account on `hello@dealdock.io` ("Create account → use my current email address instead"), so DealDock's Google setup doesn't live in a personal Gmail.

**B. Create the project and turn on the Gmail API.**
1. Console → project picker (top bar) → **New project** → name `DealDock Gmail` → Create, then select it.
2. **APIs & Services → Library** → search **Gmail API** → **Enable**.

**C. Consent screen** (Google Auth Platform: left menu **OAuth consent screen**, or **Google Auth Platform → Get started**).
1. **App information:** app name `DealDock`. User support email: pick the account's email (it only offers addresses you own).
2. **Audience:** **External**.
3. **Contact information:** an email you read.
4. Finish, then open **Branding** and fill in:
   - app home page `https://dealdock.io`
   - privacy policy `https://dealdock.io/privacy`
   - terms `https://dealdock.io/terms`
   - authorized domain `dealdock.io`

   Skip the logo for now. A logo forces brand verification before anything shows.
5. **Data access → Add or remove scopes.** Tick `openid`, `.../auth/userinfo.email`, then paste these two under "Manually add scopes":
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`

   Update, then Save.
6. **Audience → Publish app** → confirm. Status becomes **In production**. Google warns the app is unverified; that's expected (up to 100 users, who see a warning screen). **Don't leave it in Testing:** sign-ins expire every 7 days there.

**D. OAuth client.**
1. **Clients** (or Credentials) → **Create client** → type **Web application** → name `DealDock API`.
2. **Authorized redirect URIs** → add exactly `https://api.dealdock.io/email/callback`. Create.
3. Copy the **Client ID** and **Client secret** right away; the new console shows the secret once. Download the JSON as a backup.

**E. Hand over.**
1. Add three lines to `c:\code\dealdock-app\.env.live.local`:
   ```
   GOOGLE_CLIENT_ID=<client id>
   GOOGLE_CLIENT_SECRET=<client secret>
   GOOGLE_REDIRECT_URI=https://api.dealdock.io/email/callback
   ```
2. Tell me "Google keys added". **I** copy them into Doppler `prd_api` (never the worker, which refuses Google keys), wait for Railway's redeploy, and confirm the API stops answering `email_not_configured`.

**F. Test (you, after my go-ahead).**
1. `app.dealdock.io` → **Settings** → **Connect Gmail**. (New accounts see the Gmail step in onboarding instead.)
2. Google shows **"Google hasn't verified this app"** → **Advanced** → **Go to DealDock (unsafe)** → allow both permissions.
3. Back in Settings: "Gmail connected". Within a few minutes, the last 30 days of email appear in the inbox.
4. From another address, send a brand-style email ("Hi, we'd like to sponsor a reel, budget ₹30,000"). It appears in DealDock within about 2 minutes, sorted, with a draft.
5. Edit the draft → **Approve & send email**. In Gmail, the reply sits in the same thread under Sent, and the other address receives it in the thread.
6. **Settings → Disconnect** the Gmail inbox. Send another email; it no longer appears.

**Done when** all six pass. Tell me if any step fails; Sentry and the logs show where.

### 5. One real Instagram DM end to end

*You (with me watching the logs), 30 minutes. This is the most important test, and it rehearses the Meta screencast.*

You need: your tester Instagram account (the one added as Instagram Tester), a **second** Instagram account to play the "brand", and a third account with **no role** on the Meta app (a friend's is fine).

1. Tell me when you start, so I can watch the logs and Sentry.
2. Sign in at `app.dealdock.io`. If the tester is connected already, **Settings → Disconnect** it first, so the connect screen shows.
3. **Settings → Connect Instagram → "Log in with Instagram"** → sign in as the tester → approve the permissions on Meta's screen. The handle appears in Settings.
4. From the brand account, DM the tester something like *"Hi! We're a skincare brand and want to sponsor 2 reels next month. Budget around ₹40,000. Interested?"*
5. Within a minute or two it appears in DealDock's inbox with a label and a value, and a draft waits when you open it.
6. Edit one line of the draft → **Approve & send**.
7. In Instagram (brand account), the reply arrives in the same conversation.
8. From the **no-role** account, DM the tester anything. Note whether it reaches DealDock. This tells us whether fans' DMs arrive while the Meta app is in Development mode.
9. **Settings → Disconnect**, then reconnect the same way.
10. Screen-record the whole thing (see item 10A for how); it's your rehearsal.

**I check:** the DM shows as one Sentry trace from webhook to worker, and the logs answer the Unified Login questions in pending.md.

**Done when** steps 3–9 work. Tell me the result of step 8 either way.

### 6. Sign-in and team flows

*You (and your co-founder for the invite), 20 minutes. Use a private or incognito window each time.*

1. **Google sign-up:** `app.dealdock.io` → Sign up → **Continue with Google** with a Google account that has never used DealDock → onboarding starts. Finish the first step, then sign out.
2. **Email and password:** sign up with a different email and a password → enter the emailed code → onboarding starts → sign out → sign in again with the same email and password.
3. **Invite:** as yourself, **Settings → Team → Invite someone** → your co-founder's email. They open the email, accept and land in your workspace with the role you chose. Check they can see the inbox.
4. **Sign out** from the app. You land on the sign-in page, and going back to `app.dealdock.io` asks you to sign in.

**Done when** all four pass. Afterwards I can delete the throwaway test accounts.

### 7. Push notifications on real phones

*You, 20 minutes. Any time of day: notifications go out as things happen, with no quiet hours.*

**iPhone (iOS 16.4 or later):**
1. Safari → `app.dealdock.io` → sign in.
2. Share button → **Add to Home Screen** → Add. Web push on iPhone only works from the home-screen app.
3. Open DealDock **from the home-screen icon** → Settings → **Notifications → This device → Turn on** → **Allow**.

**Android:**
1. Chrome → `app.dealdock.io` → sign in → ⋮ menu → **Install app** (or "Add to Home screen").
2. Open it → Settings → **Notifications → This device → Turn on** → **Allow**.

**Test:** with **Big money DMs** on, DM the tester a valuable brand enquiry (like the one in item 5). Both phones get a notification within about a minute. Tapping it opens the conversation.

### 8. Real payment tests (Razorpay and Paddle)

*You and me, about 1 hour spread over a day. The first invoice is normally raised 30 days after a workspace first connects Instagram, so I shorten that wait for one test workspace per rail.*

**Razorpay (₹4,000, Solo):**
1. In a private window, sign up a **test workspace** with another email and choose **India** as the region.
2. Tell me that email. I move that workspace's free-period start back 31 days, nothing else.
3. Within an hour, the hourly billing run creates the Razorpay subscription. The test workspace shows a billing banner (and a push, if enabled).
4. Open it → Razorpay's page → authorize with **UPI AutoPay** in your UPI app. ₹4,000 is charged.
5. Check: in DealDock, **Settings → Billing** shows active. In Razorpay: **Subscriptions** shows it Active, and **Payments** shows ₹4,000 captured.
6. **Refund:** Razorpay → Payments → that payment → **Issue refund** → full amount → normal speed. Razorpay usually keeps its fee (about 2%).
7. **Cancel:** Razorpay → Subscriptions → that subscription → **Cancel** (immediately). DealDock shows it cancelled within a minute or two.

**Paddle ($49, Solo):**
1. Sign up another test workspace with a region **outside India** (USD).
2. Tell me the email; I shorten its wait the same way.
3. Within an hour, the billing banner appears. Open it: it goes to `app.dealdock.io/pay?_ptxn=…` with Paddle's checkout.
4. Pay with a real card that allows international payments.
5. Check: DealDock shows active. Paddle → **Transactions** shows the $49 completed, and **Subscriptions** shows it active.
6. **Refund:** Paddle → Transactions → that transaction → **Refund** (Paddle may call it "Create adjustment → Refund") → full.
7. **Cancel:** Paddle → Subscriptions → that subscription → **Cancel → Immediately**.

**Done when** both rails charged, showed active in DealDock, refunded and cancelled. I then delete both test workspaces.

### 9. Export and deletion drill

*You and me, 15 minutes plus a 7-day wait for deletion.*

**Export:** Settings → **Your data → Download everything**. Open the file and check it holds your workspace's conversations and settings.

**Deletion:**
1. Sign in to one of the throwaway workspaces from items 6 or 8.
2. Settings → **Your data → Delete account** → confirm. The workspace is scheduled for deletion in 7 days, and the same screen offers to cancel.
3. Tell me the date. After 7 days I check the database: that workspace must be gone.

### 10. Meta App Review

*You (with drafts from me), 3–4 hours, then weeks of review. Do it right after item 5 works.*

**A. Record the screencast** (under 3 minutes, one take, English).
1. **Setup on the laptop:**
   - Tab 1: `app.dealdock.io`, signed in, with the tester **disconnected**.
   - Tab 2: `instagram.com`, signed in as the brand account.
   - Recorder: Windows **Snipping Tool → Record**, or OBS, at 1080p.
2. **Script:**
   1. Say: "DealDock helps creators reply to brand enquiries. Nothing is ever sent automatically."
   2. **Connect Instagram → Log in with Instagram**. Keep Meta's permission screen visible for a few seconds. The handle appears. (This shows `instagram_basic`.)
   3. Tab 2: send a brand DM to the tester.
   4. Tab 1: it appears in the inbox. Open it and show the draft. (This shows `instagram_manage_messages` reading.)
   5. Edit the draft → **Approve & send**. Say: "Every reply needs a person to approve it."
   6. Tab 2: show the reply arriving. (This shows `instagram_manage_messages` sending.)
   7. Settings → **Disconnect**.
3. Add English captions: open the video in **Clipchamp** (built into Windows) → Captions → auto-generate → export MP4.

**B. Reviewer access.**
1. Zoho Mail admin → Users → `hello@dealdock.io` → **Email alias** → add `meta-review@dealdock.io`, so its mail lands in your inbox.
2. In the app (as yourself): Settings → **Team → Invite someone** → `meta-review@dealdock.io`, with a role that can approve and send.
3. In a private window, open the invite email → accept → sign up with a strong password. Save it in your password manager.
4. Sign in as the reviewer: the inbox and the connected tester account show.
5. **I** draft the reviewer instructions (numbered steps: URL, login, which Instagram account to DM, where the draft appears, where Approve & send is, how to disconnect). You add one screenshot per step.

**C. Check basic settings first.** [developers.facebook.com/apps](https://developers.facebook.com/apps) → DealDock → **App settings → Basic**:
- app icon (1024×1024)
- privacy policy `https://dealdock.io/privacy`
- terms `https://dealdock.io/terms`
- data deletion URL
- category
- contact email

All must be filled. Most were done on 7 Dec; the icon is the one to check.

**D. Submit.**
1. Left menu **App Review → Permissions and Features**.
2. Find `instagram_basic` → **Request advanced access**. Do the same for `instagram_manage_messages`. Request nothing else this round.
3. **App Review → Requests** → open the draft submission. For each permission, paste the use description **I** draft, upload the screencast, paste the reviewer instructions and reviewer login, and answer the data-handling questions.
4. **Submit for review.**

**E. Access Verification (Tech Provider).** In the app dashboard's review requirements (or **Verification**), start **Access verification** and answer the questionnaire with the answers **I** draft:
- encryption: TLS, and AES-256-GCM tokens
- deletion: the callbacks, and the 30 days after cancellation
- subprocessors: OpenAI, Groq, Railway, Vercel, Clerk, Sentry, PostHog

**F. Removal test (A7b),** after the recording.
1. `instagram.com` as the tester → Settings → **Website permissions → Apps and websites → Active** → DealDock → **Remove**. If Instagram offers to send a data deletion request, send it.
2. In DealDock, Settings shows Instagram **Disconnected**.
3. Instagram shows a deletion request with a confirmation code (under Apps and websites → Removed). Its status link (`api.dealdock.io/meta/data-deletion/status?code=…`) reads "deleted" within a day.
4. Tell me the time. I check the logs for which id Meta sent (an open question in pending.md). Then reconnect the tester.

**G. When Meta approves.**
1. Tell me. `META_ADVANCED_ACCESS_ENABLED` is already on in Doppler `prd_api` (since 25 December), so onboarding has no tester step to drop.
2. You switch the Meta app's **App mode** (top of the dashboard) from Development to **Live**.

If Meta rejects, forward me the reason. Most fixes are a re-recorded screencast or clearer instructions.

### 11. Google verification of the Gmail scopes

*You (with drafts from me), 2–3 hours, then 4–8 weeks. Start after item 4 works.*

1. **Domain ownership:** [search.google.com/search-console](https://search.google.com/search-console) → property `dealdock.io` → **Settings → Users and permissions** → add the Google account from 6A as **Owner**. The TXT record already exists; the account submitting must be an owner.
2. **Demo video** (YouTube, unlisted, English):
   1. Start signed in to DealDock.
   2. Connect Gmail. Show Google's consent screen with the URL bar visible: it must show the client id and both Gmail permissions.
   3. Show emails appearing and being sorted (`gmail.readonly`).
   4. Approve a drafted reply and show it in Gmail's Sent, in the thread (`gmail.send`).
   5. Disconnect.
3. **Submit:** Google Auth Platform → **Verification Center** → **Prepare for verification**. It checks branding, home page and privacy link. Then:
   - paste the scope justifications **I** draft
   - paste the video link
   - state that the privacy policy carries the Limited Use statement (dealdock.io/privacy, "Google user data" section)
   - submit
4. **Reply to Google's emails** in the same thread. Their Trust & Safety team usually asks one or two follow-up questions; forward them to me if unsure.
5. **CASA security assessment** (when Google asks for it):
   - Pick an authorized lab from Google's list (App Defense Alliance; TAC Security is a common low-cost Tier 2 choice) and pay.
   - Run the lab's scan against `app.dealdock.io` and `api.dealdock.io`, and fill in its questionnaire. **I** fix whatever it finds and help with the answers.
   - The lab sends Google a **Letter of Validation**, and Google approves.

### 12. Blind 50-draft review

*Both founders, about 2 hours each. I prepare the set.*

1. **I** generate 50 drafts from the production model on realistic DMs, shuffle them, and hide which prompt or model made each. You get one sheet per founder.
2. Each founder scores alone, without discussing:
   - **A:** send as is
   - **B:** send after a small edit
   - **C:** needs a big rewrite
   - **D:** unusable
3. Send me both sheets. I count A+B for each founder.

**Done when** both founders rate at least 70% A or B. If either is below, I look at the C and D cases and fix the prompt before creators arrive.

### 13. Adding each pilot creator (ongoing)

*You, 5 minutes per creator, within a day of their email to `hello@dealdock.io`.*

1. [developers.facebook.com/apps](https://developers.facebook.com/apps) → DealDock → **App roles → Roles** → **Add people** → **Instagram Tester** → their Instagram username → Submit.
2. Reply to the creator: *"Open instagram.com on a computer or phone browser → Settings → Website permissions → Apps and websites → Tester invites → Accept DealDock. Then connect Instagram in DealDock."*
3. Up to 500 testers. Not needed once Meta approves (item 10G).

### 14. When a `BillingNeedsManualCheck` email arrives (ongoing)

*You forward it; I fix it.*

The billing worker sends this when it can't tell whether Razorpay or Paddle created a subscription. Forward the email (it has the rail and the workspace id) to me. I check the rail's dashboard: if the subscription exists, I record it; if not, I clear the claim so the next hourly run retries. Nothing is charged twice in the meantime.

Once #20 is deployed, the hourly run first looks up such claims on the rail by their request key and settles them itself; until then every ambiguous create sends this email. After #20 it means the lookup failed or found more than one match, and the steps above still apply.

---

## Part 2: Not blocking launch

### 15. Vercel Pro

*You, 10 minutes, $20 a month. Before the first creator pays: Vercel's free plan forbids commercial use.*

1. Sign in at [vercel.com](https://vercel.com) with the account that hosts the marketing site.
2. Find the project serving `app.dealdock.io`: open each project → **Settings → Domains** and look for `app.dealdock.io`. Note which team it's under (top-left switcher).
3. With that team selected: **Settings → Billing → Upgrade to Pro**. Add a card and confirm.
4. Still in **Settings → Billing**, open **Spend Management** and set a monthly limit (for example $50), so a traffic spike can't run up a bill.

**Done when** the team shows "Pro" and both projects (marketing site and app) still load.

### 16. Railway backups and restore drill

*You and me, about 35 minutes. Do it before real creators' data is in production: it decides whether I build the nightly off-host dump (E6), and a restore then rolls back only test data.*

**Check backups:**

1. Sign in at [railway.com](https://railway.com) → project **shimmering-purpose** → click the **Postgres** service.
2. Open the **Backups** tab.
   - **If it lists backups or offers a schedule:** turn on **daily** backups (and weekly if offered), then click **Create backup** once now. Tell me "backups on". The restore drill below uses them.
   - **If there's no Backups tab, or it says upgrade:** tell me "no backups". I'll build E6: a nightly `pg_dump` to storage outside Railway, and the drill below uses that instead.

**Restore drill** (if the check above found backups):
1. Railway → Postgres → **Backups → Create backup**. Wait until it shows complete.
2. In the app, make one small, visible change, for example rename a label or edit your business summary. Note what you changed.
3. Railway → Postgres → Backups → the backup from step 1 → **Restore**. Railway stages the change; click **Deploy** to apply it.
4. When Postgres is back, open the app. The change from step 2 is gone, and everything else works.
5. Tell me; I check the API is ready and migrations are intact.

If the check found no backups, I build E6 first and then run the drill by restoring the nightly dump into a scratch database.

### 17. Two-factor login everywhere

*You, about an hour in total. Doppler and the email account matter most: Doppler holds every secret, and email resets every other password.*

Use an authenticator app (or passkeys where offered). Save each service's **recovery codes** in a password manager.

| Service | Where |
|---|---|
| **Zoho Mail** (`hello@dealdock.io`) | accounts.zoho.com → Security → Multi-factor authentication |
| **Doppler** | dashboard → avatar → Security → Two-factor; then Workplace settings → Security → **require 2FA** for everyone |
| **Meta** | Facebook: Accounts Center → Password and security → Two-factor; Business portfolio: business.facebook.com → Settings → Security Center → require 2FA for everyone |
| **Instagram tester account** | Accounts Center → Password and security → Two-factor |
| **Google** (every account used) | myaccount.google.com → Security → 2-Step Verification |
| **Paddle** | vendors.paddle.com → your profile → Two-factor authentication |
| **Razorpay** | Account & Settings → Login & security (2FA) |
| **Vercel** | Account Settings → Authentication → Two-Factor (or passkey) |
| **Railway** | Account settings → Security → Two-factor |
| **GitHub** (`itsanshugoyal`) | Settings → Password and authentication |
| **Clerk** | dashboard → your profile → Security |
| **Sentry** | User settings → Security; then Organization settings → **Require 2FA** |
| **PostHog** | Personal settings → Two-factor authentication |
| **UptimeRobot** | My settings → Two-factor |
| **Domain registrar** | Account security (wherever `dealdock.io` is registered) |

Give your co-founder their **own** login (invite them as admin) on each service rather than sharing yours.

### 18. Domain auto-renew and transfer lock

*You, 10 minutes. `dealdock.io` expires 25 Oct 2027; losing it takes down the app, API, sign-in and email.*

1. Find the registrar: search your email for the `.io` purchase receipt (the ₹7,259 renewal price).
2. Registrar → Domains → `dealdock.io`:
   - **Auto-renew: On**
   - payment card valid past October 2027
   - **Transfer lock (domain lock): On**
   - contact email: one you read
3. Tell me the registrar's name, and I'll note it.

### 19. Remove the old Vercel project

*You, 5 minutes. It posts a failing check on every PR.*

1. vercel.com → team switcher → **infinitys-projects** → project **dealdock-app-web**.
2. **Settings → Domains:** confirm `app.dealdock.io` is **not** listed there. It's served by the marketing site's account. If it is listed, stop and tell me.
3. **Settings → Git → Disconnect.** That stops the PR checks.
4. Optional: **Settings → Advanced → Delete Project.**

### 20. Chartered accountant

*You, when invoices are about to be turned on, or as yearly turnover nears ₹20 lakh, whichever comes first.*

1. Find a CA who handles SaaS or export of services: ICAI's member directory, startup networks, or an online CA service.
2. Send them:
   - the 11 invoice questions at the end of [pending.md](../pending.md)
   - DealDock's GST position: sole proprietor, not GST-registered, INR from Indian creators through Razorpay, USD through Paddle as merchant of record
   - the bank purpose code for Paddle payouts (item 1, step 6)
3. Forward me their answers. I change the invoice code to match, then we turn invoices on and remove the flag.

### 21. Lawyer

*You, before public signup, and before 13 May 2027 (most DPDP Rules obligations), and before anyone uses speaking voice.*

1. Find a lawyer with India privacy (DPDP) and tech-contract experience.
2. **I** write a one-page data-flow summary: what DealDock collects, where it flows, who processes it, retention and deletion.
3. Send them that summary, `dealdock.io/privacy`, `/terms`, `/pilot-terms` and `/data-deletion`, with the scope:
   - DPDP compliance, including DealDock processing creators' contacts' DMs on the creator's behalf
   - Meta Platform Terms
   - AI providers handling message text
   - the synthetic-audio disclosure rules if voice is planned
4. Forward me their changes; I update the pages.

### 22. Gmail: CASA or an alternative

*You decide, around 70–80 Gmail users or before public signup. Nothing to do today beyond item 11.*

The options and trade-offs are in [pending.md](../pending.md#gmail-extras). My recommendation is to do CASA Tier 2 yourself (about $540 a year).

### 23. Meta second round

*You and me, after item 10 is approved.*

1. **I** add insights to the login configuration if needed and write the use descriptions.
2. You record a short screencast: a comment on a post becoming a lead and a reply you approve, plus the results screen.
3. Request **Advanced Access** for `instagram_manage_comments` and `instagram_manage_insights` the same way as item 10D.
4. On approval I turn on `META_INSIGHTS_ENABLED` (`META_COMMENTS_ENABLED` has been on since 25 December, for the first review).

---

## What I do, and what I need from you first

| Item | What I do | Waiting on you for |
|---|---|---|
| 4 | Upload Google keys to Doppler `prd_api`, confirm Gmail appears | Keys in `.env.live.local` |
| 5, 10F | Watch the trace and logs; answer the Unified Login questions | You telling me when you start |
| 6, 8, 9 | Shorten the free period for test workspaces, check the deletion, clean up test accounts | The test emails |
| 10 | Draft reviewer instructions, permission descriptions, questionnaire answers | Your go-ahead |
| 11 | Draft scope justifications; fix CASA findings | Item 4 done |
| 12 | Prepare the 50-draft blind set | Your go-ahead |
| 14 | Fix billing claims | Forwarded alert emails |
| 16 | Build E6 nightly dump if needed | "backups on" or "no backups" |
| 21 | Write the data-flow summary | When you pick a lawyer |
