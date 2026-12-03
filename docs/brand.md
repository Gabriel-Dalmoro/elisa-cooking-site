# Brand kit — everything the app generates looks like the website

One place: `src/lib/brand/`.

- `tokens.ts` — the name (« Elisa » + rose « Batch Cooking »), colours (rose #E1567A, warm greys
  « stone », cream background), corner radius, fonts, site URL, logo.
- `pdf.ts` — PDFs: Playfair Display (titles, names) and Geist (text) embedded from `public/fonts`
  (OFL licences there), the header (logo + name, kind of document + date), Playfair titles, white
  cards with round corners, pills, small uppercase labels, the footer with page numbers.
- `email.ts` — e-mails: logo + name on the cream background, a white rounded card, Playfair titles,
  Geist text (Google Fonts with fallbacks), rose buttons, sections with small labels.

Uses it today: the groceries refund PDF (and its receipts), the reheating guide PDF, the refund
e-mail, the menu-choices e-mail to Elisa, booking e-mails, the Gmail test e-mail, feedback e-mails.
Anything new (invoices, reminders, …): build it with these blocks, never with its own styles.
