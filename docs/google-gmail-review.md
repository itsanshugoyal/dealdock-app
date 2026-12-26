# Google review of the Gmail permissions: what to submit

For runbook [item 11](launch-runbook.md#11-google-verification-of-the-gmail-scopes). Written 26 December 2026 from Google's rules: [restricted scopes](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification), [justification](https://support.google.com/cloud/answer/13464321), [demo video](https://support.google.com/cloud/answer/13804565), [Gmail policy](https://developers.google.com/gmail/api/policy). A person submits the form.

DealDock fits the Gmail policy's "productivity applications" use: it sorts a creator's brand emails and drafts replies inside a conversation view.

## Reasons for each permission

**`gmail.readonly` (restricted)**

> DealDock is an inbox for content creators. It shows brand emails beside Instagram DMs, sorts them (brand deal, coaching enquiry, spam and so on), works out what each may be worth, and drafts a reply for the creator to edit and approve.
>
> We use gmail.readonly to read the conversations in the creator's own inbox: the last 30 days when they connect, then new messages. We read the sender, subject, date and message text, and show the conversation in DealDock. We read the creator's own replies in those conversations so DealDock knows which ones are already answered. Attachments are opened only when the creator clicks one, and are not stored. We skip Promotions, Social, Updates, Forums, Spam, Trash, drafts and chats, and automated mail from no-reply senders.
>
> Narrower permissions are not enough. gmail.metadata gives headers without the message text, so DealDock could not show the email, tell a paid brief from spam, or draft a relevant reply. The gmail.addons permissions work only inside a Gmail add-on, while DealDock is its own web app that shows email and Instagram together. We do not ask for gmail.modify or full mailbox access, because DealDock never changes, labels or deletes anything in Gmail.

**`gmail.send` (sensitive)**

> When a creator approves a drafted reply, DealDock sends that one reply from their own address, in the same Gmail conversation. Nothing is sent automatically: each message needs a signed-in person to approve that specific text. We do not send bulk or marketing email.
>
> This is the narrowest permission that sends email. gmail.compose would also let us manage drafts in Gmail, which we don't need.

**`openid` and `email`** (no review): show which inbox is connected.

## If Google asks about AI

- Message text goes to OpenAI's business API, only to sort that message and draft that creator's reply. OpenAI's API terms don't allow training on it, and DealDock trains no model on Gmail data.
- The privacy policy says so (dealdock.io/privacy, "AI processing" and "Google user data", which carries the Limited Use statement), and the app says so beside Connect Gmail, before Google's screen.
- Gmail tokens are encrypted by the application (AES-256-GCM) and never reach the browser. Don't claim that the database itself is encrypted at rest until Railway confirms it.
- An email can't make DealDock act: the model only returns a label or a draft, and a person approves every send.

## Demo video

YouTube, **Unlisted**, English, with a short voice-over. One take, address bar visible throughout.

1. `dealdock.io`, then sign in at `app.dealdock.io`.
2. Settings → Email: hold on the line that says what DealDock reads, then **Connect Gmail**.
3. Google's screens in English: choose the account, pass the "hasn't verified this app" notice, then tick both Gmail boxes (they start empty) and hold on the consent screen with both permissions and "DealDock" readable. Click into the address bar so `client_id` shows.
4. Back in DealDock: emails from the last 30 days, sorted, and one opened (`gmail.readonly`).
5. Open a brand email, edit the draft, **Approve & send email**. Then show it in Gmail's Sent, in the same conversation (`gmail.send`).
6. Settings → **Disconnect**.

Use a sample inbox with no real people's email in it.

## Before submitting

- The project's contacts are current, and `dealdock.io` is verified in Search Console by an owner of the project.
- The permissions listed under Data Access are exactly the four above.
- The video link opens in a private window.
