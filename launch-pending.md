# Launch pending

Only what still blocks launch; finished items are removed (history: `git log -p launch-pending.md`). Launch is the private pilot first: Instagram DMs and Gmail, text replies, creators onboarded personally. Everything optional, later or waiting on a trigger is in [pending.md](pending.md). Step-by-step instructions: [docs/launch-runbook.md](docs/launch-runbook.md). Production settings per service: [docs/deploy-railway-vercel.md](docs/deploy-railway-vercel.md#9-production-settings-per-service). Updated 26 December 2026, checked against the live dashboards.

## 1. Before the first creator uses production

1. **Two sign-in checks** on `app.dealdock.io`: sign up with an email and password (Google sign-up, sign-in and sign-out work), and one teammate invite on a Studio or Roster workspace. Invites never reached anyone until 26 December; the fix is tested, but no real invite has been accepted yet. Steps: [runbook item 6](docs/launch-runbook.md#6-sign-in-and-team-flows).
2. **Razorpay live (A8):** one real ₹4,000 charge and refund. No plan has a subscription yet.
3. **Push notifications** on a real iPhone and a real Android phone.
4. **Deletion drill:** delete one throwaway workspace and check after its 7 days that it's gone.
5. **Blind 50-draft review.** Both founders blind-score 50 real drafts from the production model (OpenAI `gpt-6-luna` at high effort). At least 70% rated A or B, scores recorded.

## 2. Gmail

Connecting is live, on Google's unverified tier: up to 100 users in total, who click through a "Google hasn't verified this app" screen. The branding is verified and shown to users since 26 December.

1. **Live test,** in a workspace other than DealDock Review: an inbox connects, the last 30 days sync, an approved reply goes out as a threaded Gmail reply, and disconnecting stops syncing. Until it passes, don't count on Gmail for a pilot creator. Steps: [runbook item 4](docs/launch-runbook.md#4-gmail-live-test).
2. **Google's review of the Gmail permissions,** 4–8 weeks. Needed before the 100th Gmail user and for public signup, and it removes the warning screen. The form answers and video script are written: [docs/google-gmail-review.md](docs/google-gmail-review.md). Left: record the demo video (after the live test passes), submit, then the yearly CASA security assessment from an approved lab (about $540–1,800 a year). Alternatives and the fallback: [pending.md](pending.md#gmail-extras).

## 3. Creators outside India: Paddle (A8b)

1. **Payouts:** Paddle is still reviewing the payout details ("Submitted" on 26 December).
2. One real checkout through `/pay` from a non-INR workspace, then refund it. The webhook marks the subscription active.

## 4. Instagram: checks now that the app is live

Meta approved the app on 25 December, it was published on 26 December, and DMs and keyword comments arrive within seconds by webhook.

1. **An Instagram account with no role on the Meta app can connect.** The account's owner has to log in. Until this passes, add each pilot creator as an Instagram Tester within a day of their email (App roles → Roles → Add people → Instagram Tester), and tell them to accept the invite before connecting: onboarding no longer shows that step.
2. **A7b:** remove DealDock from a connected account's Instagram and request deletion. The account shows as disconnected and the status page reads "deleted". Reconnect afterwards.

## 5. While the pilot runs

- On every `BillingNeedsManualCheck` alert: look the org up in the rail's dashboard, then save the subscription or clear `firstInvoiceRequestedAt` ([runbook item 14](docs/launch-runbook.md#14-when-a-billingneedsmanualcheck-email-arrives-ongoing)). The hourly sweep settles most of these itself, and the alert fires only when it can't.
