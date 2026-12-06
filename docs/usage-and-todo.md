# « À faire » on the home page, a shorter menu, and usage tracking (v1.10.1)

## « À faire » (src/lib/todo.ts)
Under the « Aujourd'hui » card, foldable (« Replier » / « Afficher », remembered on the device; folded, one line still shows the most urgent thing). At most four things, the most urgent first (« N autres » shows the rest, « Plus
tard » hides one until tomorrow). Worked out each time the home page opens; each disappears once done.

| What | When | Urgency |
|---|---|---|
| Add the receipts | a session is over (its slot has ended, or 3 h after the arrival time) and has no ticket — grouped | 90 today, 95 older |
| Client hasn't chosen | a session today (not over) to 3 days ahead, menu open, no choice | 88 ≤ 1 day, 74 in 2 days, 60 in 3; +4 if the link isn't sent |
| Open the menu | sessions coming and that week's menu isn't open | 86 |
| Send the groceries | ticket added, not sent | 82 |
| Reheating guide | dishes still on the template, sessions in the next 2 days | 58 |
| Remind a client | refund sent 3+ days ago, not paid | 45 + 2/day (max 70) |
| Next week's menu | from Wednesday, not open yet | 42, 66 from Friday |

A chef only sees « hasn't chosen » for their own sessions. The rules are pure (`computeTodo`) and tested.

## A shorter menu
Pages marked `rare` in `src/lib/adminNav.ts` (price calculator, gift cards, rental sheets, team,
e-mails) and pages not switched on yet (booking, e-mail on the live site) wait under « Plus d'outils »,
in the left menu and on the home page. Still reachable, never in the way.

## Usage tracking (migration 017)
Live site only, never on previews, never for the e-mails in `ANALYTICS_EXCLUDE_EMAILS`. Records each
admin page opened (which page, when, phone or computer, how long it stayed on screen) — nothing typed.
See it in the admin, **developer login only**: « Développeur → Usage de l'admin » (`/admin/usage`, 7 / 30 / 90
days): per person, pages from most to least used, by day, by hour, and the pages never opened. For any
other login the page doesn't exist (404) and isn't in the menu. The developer is never tracked.

Vercel (Production): `DEVELOPER_EMAILS` = the e-mail of your admin login (several: comma-separated).
