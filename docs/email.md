# E-mail in the app (v1.6.0) — replacing n8n

The app sends its own e-mails, from the business's own Gmail. No n8n.

- **Admin → E-mails** (Elisa only): « Connecter Gmail » once (Google sign-in, permission to *send*
  only, never to read), « M'envoyer un test », and every e-mail the app sent with its status.
- **Outbox** (`outbound_messages`, migration 015): every e-mail is saved first (with its attachments
  in the private `mail` bucket), then sent. Failed → tried again after 5 min, 30 min, 2 h, 12 h:
  each time the E-mails page opens and by the daily job (`/api/cron/outbox`, `vercel.json`).
  A Gmail access problem (revoked, password changed) is not retried by itself: reconnect Gmail,
  and the e-mails waiting leave at once.
- **After sending**, per kind: `grocery_refund` → the refund becomes « envoyé ».
- **Security**: only an encrypted refresh token is stored (AES-256-GCM, key in `MAIL_TOKEN_KEY`).
  Header injection is neutralised (line breaks in a subject or name are flattened).
- **Previews** (test mode): e-mails are kept with the status « test » and never leave, except the
  test e-mail the account sends to itself.

To use it in a new feature: `await sendMail({ kind, relatedId, to, subject, html, text, attachments })`
from `src/lib/mail/outbox.ts`, and add what happens after sending in `afterSent()`.

## On the live site and on previews

- **Live site**: the E-mails page is greyed out « Bientôt » until `MAIL_LIVE=1` (Vercel, Production)
  — after the Google setup below. Until then, refunds are downloaded as PDF and sent by hand.
- **Previews without the Google setup**: « Connecter Gmail » connects a **demo Gmail** (no Google):
  « M'envoyer un test », « Simuler un échec » → « Réessayer », and refunds all work; nothing is sent.

## One-time setup

1. **Google Cloud** (same project as the calendar service account) → APIs & Services:
   - **Library** → enable **Gmail API**.
   - **OAuth consent screen** → External; app name « Elisa Batch Cooking », support e-mail, authorised
     domain `elisabatchcooking.com`; scopes: `openid`, `email`, `…/auth/gmail.send`;
     **Publish app** (« In production »). Until Google verifies it, the sign-in shows « Google
     hasn't verified this app » → *Advanced* → *Go to Elisa Batch Cooking*: fine for Elisa.
     (Left « Testing », access expires every 7 days.)
   - **Credentials** → Create OAuth client ID → Web application. Authorised redirect URIs:
     `https://www.elisabatchcooking.com/api/admin/mail/callback`, `https://elisabatchcooking.com/api/admin/mail/callback`
     (+ a preview's address + `/api/admin/mail/callback` to try it there).
2. **Vercel** env (Production, and Preview to try): `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
   `MAIL_TOKEN_KEY` (any random text, 32+ characters — `openssl rand -base64 32`), `CRON_SECRET`
   (random text; Vercel sends it to the daily job), then `MAIL_LIVE=1`. Redeploy.
3. Supabase: migration **015**.
4. Admin → E-mails → Connecter Gmail (as contactchefelisa@gmail.com) → M'envoyer un test.

## Next n8n workflows to move here
Menu-choice e-mails, gift cards, lead and booking e-mails (with booking), subscriptions, the 24 h
follow-up (a scheduled job). Each one: replace the webhook call by `sendMail`, check, then switch the
n8n workflow off.
