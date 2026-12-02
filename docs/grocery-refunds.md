# Remboursements courses (v1.7.0)

**Live now (Elisa only):** her details and bank account are built in (`src/lib/refunds/defaults.ts`,
as on her own document); she downloads the PDF (one page + the receipt), sends it herself and taps
« Envoyé ». Sending from the app shows « Bientôt » until e-mail is switched on (`docs/email.md`).
The planning shows, per session, whether the ticket is added and the PDF downloaded.

Groceries are not part of the session price: Elisa advances them and asks them back at cost, after
every session, with her « Demande de remboursement de frais avancés – Courses alimentaires ».

## How it works

1. **Admin → Remboursements**: every session of the last 45 days without a refund is under « Tickets à ajouter ».
2. Photo of the receipt (camera or gallery). The photo is read **on the phone** (Tesseract, free, nothing
   sent anywhere): total and shop are pre-filled; code checks the guess (a total is the biggest amount,
   between 1 and 1 500 €) and says « à vérifier » when unsure. Elisa always confirms the amount.
3. Option pâtisserie and frais de déplacement as on her template. Total = the three.
4. « Préparer l'e-mail »: the PDF (her template, her details, the receipt on page 2, a transfer reference
   like `COURSES-SIMPSON-0112`) and the e-mail, both editable, sent **from contactchefelisa@gmail.com** (the app's own Gmail connection).
5. Status: à envoyer → en attente de paiement → payé (she ticks « Payé »).

Her details (bank account, payment terms) are typed once in « Vos coordonnées » (stored on `businesses`,
per business for the app to come). Migration **014** must be run.

## Sending

Through the app's own e-mail (no n8n): see `docs/email.md`. The refund e-mail goes into the
outbox with the PDF attached, leaves from the connected Gmail, and the refund becomes « envoyé »
once it has left. On previews nothing leaves (status « test »).

Without Gmail connected, the page offers « Télécharger » + « Je l'ai envoyé ».
