# Meta App Review: answers to paste

For the DealDock app (ID 1507632491179829), use case Instagram API, Unified Login. Written 25 December 2026 from the code. Steps are in [launch-runbook.md, item 10](launch-runbook.md#10-meta-app-review); background is in [meta-app-review.md](meta-app-review.md).

**Request:** `instagram_basic`, `instagram_manage_messages` and `instagram_manage_comments` (the owner's decision, 25 December). Meta adds `public_profile` itself.
**Removed on 25 December:** `ads_management`, `ads_read` and `instagram_content_publish`. DealDock never calls them.

## State of the form (25 December)

Saved in Meta's form: the three permission texts and their agreements, the service providers, the responsible entity (DealDock, India), "No" to national security requests, "None of the above" for policies on authority requests (DealDock has no written policy), the website platform (https://app.dealdock.io/), the reviewer steps, "Yes" to Facebook Login, and one video for each permission. All five sections are ticked, and the owner has entered the reviewer's password. **The owner submitted it on 25 December 2026; Meta shows "Review in progress"** and says most submissions are reviewed within 20 days (about 14 January 2027).

Until Meta decides, keep the reviewer's path working: don't change the reviewer's password, disconnect @dealdock.io from DealDock Review, remove the keyword PRICE, or change the Meta app's settings. If the reviewer disconnects @dealdock.io, connect it again.

Done on 25 December:

- **Code and settings:** deployed. `META_COMMENTS_ENABLED` is on in `prd_api`, and `AI_FALLBACK_PROVIDER` is `openai` in `prd_api` and `prd_worker`, which means no fallback, so Groq gets no messages.
- **Reviewer login:** `meta-review@dealdock.io` (an alias of hello@) has its own workspace, DealDock Review. An invite wouldn't do: Solo has one seat, and an invited assistant can't open the comment keywords or disconnect Instagram. In Clerk, "App review account" is on for that one user, so they aren't asked for an emailed code; Device Trust stays on for everyone else. Tried in a private window: only the password is asked for.
- **Test account:** @dealdock.io (the owner's choice) is an Instagram Tester, connected to DealDock Review with the profile, messages and comments permissions, sample prices and the keyword PRICE. The reviewer can read this account's DMs. @_luffy_110 can't be connected (private, so not professional), but it can write and comment.
- **Real tests from @_luffy_110:** a DM came in, was edited, approved and arrived in Instagram; a PRICE comment came into Inbox → Comments, and its private reply arrived. An unsent message was erased in DealDock, with the draft that quoted it, about 70 seconds later. @dealdock.io was disconnected and connected again with "Connect another Instagram account", and the next DM arrived. The app was still unpublished.
- **Videos** ([Meta's rules](https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings)): profile 2:02, messages 5:01, comments 3:48, with captions, no sound, and waits marked as sped up. Each starts signed out and shows the DealDock sign-in, Facebook Login for Business and the permission screen. The messages video also shows an unsent message, which Meta's [guide for apps used by other businesses](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-other-businesses) asks for.
- **A reviewer can connect their own account:** disconnecting @dealdock.io frees the place on the Solo plan, and onboarding no longer mentions the pilot invite. Connecting an account with no role on the app is not tested: before approval, that part is up to Meta.

Don't switch the app to Live, and don't change its settings, between Submit and the decision: Meta says settings changes can mean another review. Each permission needs one successful API call in the 30 days before Submit.

## How the app uses Instagram (general description)

> DealDock is an inbox assistant for Instagram creators. A creator connects their own professional Instagram account. DealDock shows the direct messages people send them, marks which ones are business enquiries (a brand asking for a paid post, or someone asking to buy the creator's service), and suggests a reply. The creator reads the suggestion, edits it if they like, and taps "Approve & send". Nothing is sent without that tap: DealDock has no automatic replies, no bulk messages and no scheduled messages. It also shows comments that use a keyword the creator chose, and lets the creator send one approved private reply to each. DealDock does not post content and does not run ads.

## instagram_basic

> DealDock uses instagram_basic to identify the professional account a creator chooses to connect, and to read that account's own profile and recent posts.
>
> - After login we read the account's ID and username, so the creator can see which account is connected and messages go to the right workspace.
> - We read the account's name, bio, website, follower count, media count and profile picture. The creator sees these on "About you" and on their rate card, so they don't have to type them again.
> - We read the account's recent posts (caption, link, date, type, like and comment counts). DealDock uses them to ask the creator whether a post is one they promised to a brand, so they can mark that work as delivered.
>
> We only read the account that the creator connected. We don't read other accounts' media. Without this permission a creator could not connect an account or see which one is connected.
>
> In the video: the creator connects Instagram, approves the permissions on Meta's screen, and returns to DealDock, which shows the connected username.

## instagram_manage_messages

> DealDock uses instagram_manage_messages to show a creator their own Instagram conversations and to send the replies they approve.
>
> - Reading: we receive new messages and read the conversations of the connected account. DealDock shows them in the creator's inbox, labels business enquiries, and drafts a reply for the creator to review. We also read the sender's name, username, picture, follower count and verified status, so the creator can judge who is writing.
> - Sending: when the creator taps "Approve & send" on a specific reply, we send that text to that conversation. Our server refuses any send that a signed-in person has not approved.
>
> We send only within 24 hours of the person's last message. After that DealDock doesn't send, and tells the creator to reply in Instagram.
>
> Without this permission DealDock could not show a creator their enquiries or send the replies they approve, which is the whole purpose of the app.
>
> In the video: a brand account sends a message, it appears in DealDock, the creator edits the suggested reply and taps "Approve & send", and the reply appears in the same Instagram conversation.
>
> Unsent messages: when someone unsends a message in Instagram, DealDock erases what it said, along with any suggested reply written from it, and shows "Unsent a message" in its place. The end of the video shows this. To test it, follow step 8 of the reviewer instructions: send one more message in the same conversation, wait until it appears in DealDock, then unsend it in Instagram. The change shows within about four minutes. Once our app is published, Meta's webhook makes it immediate.

## instagram_manage_comments

**In this round** (the owner's decision, 25 December). What to know:

- Private replies need it ([Meta](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/private-replies)), so asking for it is legitimate.
- Meta sends comment webhooks only to apps that already have Advanced Access ([Meta](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)), so DealDock also reads comments from the creator's recent posts. Tried on 25 December with the app unpublished: a comment from @_luffy_110 came in and the private reply arrived.
- Meta describes the permission as reading, updating and deleting comments. Another developer reports a rejection because the video didn't show a comment added, edited and deleted from the app ([their pull request](https://github.com/YATB-Labs/glendy/pull/276); their wording, not Meta's). DealDock only reads and replies privately, so a refusal on this one permission is possible.

> DealDock uses instagram_manage_comments to help a creator answer people who ask about buying in the comments on the creator's own posts.
>
> - Reading: the creator chooses a few keywords in Settings, for example "PRICE". When someone else comments one of those words on the creator's own post, DealDock shows that comment in Inbox, under Comments, with a link to the post. Comments that don't use a keyword are not stored.
> - Replying: DealDock drafts one private reply to that comment. The creator reads it, edits it if they like, and sends it, or skips it. We send at most one private reply for each comment, and only within 7 days of the comment. Nothing is sent without the creator's approval.
>
> DealDock does not post public comments, and does not delete or hide comments.
>
> Without this permission a creator would have to search every post by hand to find people asking for prices, and could not answer them privately from DealDock.
>
> In the video: a person comments "PRICE" on the creator's post, the comment appears in DealDock, the creator edits the suggested private reply and sends it, and the reply arrives in that person's Instagram messages.

## Reviewer instructions

This is the text saved in the form.

> DealDock is a web app where Instagram creators answer business messages. Nothing is sent automatically: a person approves every reply.
>
> USE OF META APIS: People sign in to DealDock with their own DealDock account, not with Facebook Login. After signing in, a creator connects their Instagram professional account with Facebook Login for Business (Instagram API with Unified Login). We use instagram_basic to show which account is connected and read its own profile and posts, instagram_manage_messages to show its conversations and send approved replies, and instagram_manage_comments to show keyword comments on its own posts and send one approved private reply to each.
>
> SIGN IN
> 1. Go to https://app.dealdock.io and sign in with the test login given in the test credentials field below.
> 2. Open Settings, then Connections. The Instagram section shows the connected test account, @dealdock.io (instagram_basic). To see Facebook Login for Business yourself, use steps 15 and 16 at the end. It is also in every screen recording.
>
> MESSAGES (instagram_manage_messages)
> 3. In Instagram, from any other account, send @dealdock.io a direct message, for example: "Hi, we'd love one Reel and two Stories for our January launch. What do you charge?"
> 4. In DealDock, open Inbox. The message appears within about two minutes. If it doesn't, refresh the page once.
> 5. Open the conversation. The suggested reply is in the box at the bottom. If it still says "No draft yet", wait a minute or select "Ask Docky for a draft". Nothing has been sent yet.
> 6. Edit the text if you like, then select "Approve & send".
> 7. In Instagram, the reply arrives in the same conversation.
> 8. To test an unsent message, send @dealdock.io one more message in the same conversation and wait until it appears in DealDock. Then unsend it in Instagram. Within about four minutes DealDock erases what it said and shows "Unsent a message".
>
> COMMENTS (instagram_manage_comments)
> 9. In DealDock, open Settings, Connections, Comment leads. The keyword PRICE is already saved.
> 10. In Instagram, from another account, comment PRICE on any post by @dealdock.io.
> 11. In DealDock, open Inbox, then Comments. The comment appears with a suggested private reply. It can take a few minutes. If it isn't there, refresh the page once.
> 12. Edit the text if you like, then select "Approve & send privately". Instagram allows one private reply for each comment.
> 13. In Instagram, the reply arrives in the commenter's messages.
>
> DISCONNECT AND FACEBOOK LOGIN (please do this last)
> 14. In Settings, Connections, select "Disconnect" next to the account. DealDock stops receiving its messages and deletes its access.
> 15. Select "Connect another Instagram account". Facebook Login for Business opens. Log in with your own Facebook account and choose an Instagram professional account you manage.
> 16. Meta shows the permissions DealDock asks for. Confirm them, and you return to DealDock, which shows your account as connected.
>
> ABOUT THE SCREEN RECORDINGS
> Each recording starts signed out and shows the DealDock sign-in, then Facebook Login for Business and the permission screen. After the sign-in, we used a browser assistant (Claude, by Anthropic) to do the clicking and typing for the recording, so its orange border and the label "Claude is working here" are visible. It is not part of DealDock and creators do not need it. DealDock's own suggested replies use OpenAI.

## Data handling

Meta changes the wording of these questions. Match each one to the closest answer.

| Question | Answer |
|---|---|
| What data do you receive from Meta? | The connected account's profile and recent posts; messages in that account's conversations; the sender's name, username, picture, follower count and verified status. |
| Why? | To show the creator their messages, sort business enquiries, draft replies they approve, and keep a record of their deals. |
| Do you sell it, or use it for advertising? | No. |
| Where is it stored? | Singapore (Railway: API, worker and database). |
| How is it protected in transit? | HTTPS (TLS) between the browser, DealDock and Meta. |
| How are access tokens protected? | Encrypted by the application with AES-256-GCM before they are stored. They are never sent to the browser. |
| Who can see a creator's data? | People in that creator's workspace, after signing in. Every query is limited to that workspace. |
| Do you log message content? | No. Error reports are stripped of message text, and product analytics masks on-screen text. |
| How do people ask for deletion? | In the app (Settings → Your data), at https://dealdock.io/data-deletion, or by removing DealDock in Instagram and asking for deletion. Meta's data deletion callback is https://api.dealdock.io/meta/data-deletion, and it returns a status link and confirmation code. |
| How long do you keep it? | While the workspace is active. A workspace is deleted 7 days after its owner asks, or 30 days after it is cancelled. A deletion request through Instagram usually finishes within a day, and always within 30 days. |

**Service providers (processors) on the form.** Meta asks who can access Platform Data, which it defines to include access tokens and the app secret, and which countries they access it from.

| Provider | Why it's listed | Countries entered |
|---|---|---|
| OpenAI | Receives message text, to sort messages and draft replies | The 29 on its subprocessor list of 15 December 2026 |
| Railway Corporation | Hosts the API, worker and database: stored messages, encrypted tokens | Singapore, US |
| Doppler | Stores the Meta app secret | US |

Not listed: **Vercel** (serves the web app's code; Instagram data goes from the browser straight to the API on Railway), **Groq** (owner's decision: production uses OpenAI only), and **Clerk, Sentry and PostHog** (sign-in, errors and analytics without Instagram data). Railway and Doppler publish no full list of the countries their support staff work from.

## Only the owner can answer

- **Database encryption at rest:** not confirmed for Railway's Postgres. Say only that tokens are encrypted by the application, unless Railway confirms the rest.

## Screencast script (under 3 minutes, one take)

Meta wants a separate video for each permission, so use this take for `instagram_manage_messages`, and a short one of steps 1 and 2 plus the profile on "About you" for `instagram_basic`. Start signed out and show the DealDock sign-in too. Meta's tips: English, 1080p or better, screen width 1440 or less, mouse rather than keyboard, captions, no audio needed.

Start with @dealdock.io disconnected in DealDock, and Instagram open as the brand account in a second tab.

| Step | On screen | Caption |
|---|---|---|
| 1 | DealDock, Settings → Connections | "DealDock helps creators answer business messages. Nothing is sent automatically." |
| 2 | Connect Instagram; hold on Meta's permission screen for 3 seconds; return with @dealdock.io shown | "The creator connects their own account and approves the permissions." |
| 3 | Instagram: send a brand message to @dealdock.io | "A brand sends a direct message." |
| 4 | DealDock: the message appears; open it; show Docky's read and the draft | "It appears in the creator's DealDock inbox, with a suggested reply." |
| 5 | Edit a few words; select Approve & send | "A person edits and approves every reply." |
| 6 | Instagram: the reply is in the conversation | "The approved reply arrives in Instagram." |
| 7 | DealDock: Settings → Disconnect | "The creator can disconnect at any time." |

For unsent messages, send one more message in the same conversation, wait for it in DealDock, unsend it in Instagram, and wait for "Unsent a message" (up to four minutes while the app is unpublished; the webhook needs a Live app).

Don't cut the wait in step 4: say in the caption that it can take up to two minutes.
