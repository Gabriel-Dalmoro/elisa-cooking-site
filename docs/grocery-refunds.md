# Remboursements courses (v1.5.0)

Groceries are not part of the session price: Elisa advances them and asks them back at cost, after
every session, with her « Demande de remboursement de frais avancés – Courses alimentaires ».

## How it works

1. **Admin → Remboursements**: every session of the last 45 days without a refund is under « Tickets à ajouter ».
2. Photo of the receipt (camera or gallery). The photo is read **on the phone** (Tesseract, free, nothing
   sent anywhere): total and shop are pre-filled; code checks the guess (a total is the biggest amount,
   between 1 and 1 500 €) and says « à vérifier » when unsure. Elisa always confirms the amount.
3. Option pâtisserie and frais de déplacement as on her template. Total = the three.
4. « Préparer l'e-mail »: the PDF (her template, her details, the receipt on page 2, a transfer reference
   like `COURSES-SIMPSON-0112`) and the e-mail, both editable, sent **from contactchefelisa@gmail.com via n8n**.
5. Status: à envoyer → en attente de paiement → payé (she ticks « Payé »).

Her details (bank account, payment terms) are typed once in « Vos coordonnées » (stored on `businesses`,
per business for the app to come). Migration **014** must be run.

## Sending: the n8n workflow

The app posts to `N8N_REFUND_WEBHOOK_URL` (Vercel env, Production). Never on previews (test mode).

```json
{ "type": "grocery_refund", "to": "client@…", "replyTo": "contactchefelisa@gmail.com",
  "subject": "…", "html": "<p>…</p>", "text": "…", "fileName": "Remboursement_courses_….pdf",
  "pdfBase64": "JVBERi0…" }
```

Workflow: **Webhook** (POST, respond « When last node finishes » so the app knows it was sent)
→ **Convert to File** (Move Base64 String to File, from `body.pdfBase64`, file name `{{ $json.body.fileName }}`,
MIME `application/pdf`) → **Gmail · Send** (her Gmail OAuth2 credential, To `{{ $('Webhook').item.json.body.to }}`,
Subject, HTML message, Attachments: `data`).

Without the webhook, the page offers « Télécharger » + « Je l'ai envoyé ».
