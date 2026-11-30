/**
 * E-mails sent by the app (booking). OFF until a sending service is set up:
 * nothing is sent unless RESEND_API_KEY and EMAIL_FROM are set (environment variables only).
 * Until then, Elisa keeps getting her n8n e-mails, which still run in parallel.
 *
 * Resend's HTTP API is used directly (no extra package): https://resend.com/docs/api-reference/emails/send-email
 */

import { isTestEnvironment } from './testMode';

export interface EmailResult { sent: boolean; reason?: string }

export function emailConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(input: { to: string; subject: string; html: string; replyTo?: string }): Promise<EmailResult> {
    if (isTestEnvironment()) return { sent: false, reason: 'test_mode' };
    if (!emailConfigured()) return { sent: false, reason: 'not_configured' };
    if (!input.to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.to)) return { sent: false, reason: 'no_recipient' };
    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [input.to], subject: input.subject, html: input.html, ...(input.replyTo ? { reply_to: input.replyTo } : {}) }),
            signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) return { sent: false, reason: `http_${res.status}` };
        return { sent: true };
    } catch (error) {
        return { sent: false, reason: error instanceof Error ? error.message : 'error' };
    }
}

// ---------------------------------------------------------------- templates (same look as the n8n e-mails)

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function layout(title: string, body: string): string {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#fafaf9;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1c1917;line-height:1.6;">
<div style="max-width:600px;margin:0 auto;padding:32px 16px;">
<p style="text-align:center;font-weight:700;font-size:18px;margin:0 0 24px;">Elisa <span style="color:#E1567A;">Batch Cooking</span></p>
<div style="background:#ffffff;border:1px solid #e7e5e4;border-radius:24px;padding:28px;">${body}</div>
</div></body></html>`;
}

const row = (label: string, value: string) =>
    value ? `<tr><td style="padding:4px 12px 4px 0;color:#78716c;font-size:14px;white-space:nowrap;">${esc(label)}</td><td style="padding:4px 0;font-size:14px;">${esc(value)}</td></tr>` : '';

export interface LeadEmailData {
    name: string; email: string; phone: string; address: string; distanceKm: number | null;
    dishCount: number | null; personCount: number | null; frequencyLabel: string; priceClient: string;
    avanceImmediate: boolean | null; message: string;
}

const leadTable = (l: LeadEmailData) => `<table style="border-collapse:collapse;margin:12px 0;">
${row('Téléphone', l.phone)}${row('E-mail', l.email)}${row('Adresse', l.address)}
${row('Distance', l.distanceKm != null ? `${l.distanceKm.toFixed(1).replace('.', ',')} km` : '')}
${row('Formule', [l.dishCount && `${l.dishCount} recettes`, l.personCount && `${l.personCount} pers.`, l.frequencyLabel].filter(Boolean).join(' · '))}
${row('Prix client', l.priceClient)}
${row('Avance immédiate', l.avanceImmediate == null ? '' : l.avanceImmediate ? 'Oui' : 'Non')}
${row('Message', l.message)}
</table>`;

/** To Elisa: someone just did a price simulation. */
export function newLeadEmail(l: LeadEmailData, adminUrl: string) {
    return {
        subject: `Nouvelle demande : ${l.name}`,
        html: layout("Nouvelle demande", `<h1 style="font-size:20px;margin:0 0 8px;">Nouvelle demande : ${esc(l.name)}</h1>${leadTable(l)}
<p style="margin:20px 0 0;"><a href="${esc(adminUrl)}" style="background:#E1567A;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">Voir dans l’admin</a></p>`)
    };
}

/** To Elisa: a lead held a slot (24 h to confirm). */
export function slotHeldEmail(l: LeadEmailData, slot: string, adminUrl: string) {
    return {
        subject: `Créneau réservé : ${l.name}, ${slot}`,
        html: layout('Créneau réservé', `<h1 style="font-size:20px;margin:0 0 8px;">${esc(l.name)} a réservé ${esc(slot)}</h1>
<p style="margin:0;color:#57534e;">Le créneau est gardé 24 h. Confirmez-le dans l’admin en choisissant qui cuisine.</p>${leadTable(l)}
<p style="margin:20px 0 0;"><a href="${esc(adminUrl)}" style="background:#E1567A;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">Confirmer</a></p>`)
    };
}

/** To the client: their slot is held. */
export function slotHeldClientEmail(firstName: string, slot: string, avanceImmediate: boolean) {
    const next = avanceImmediate
        ? 'Elisa vous contacte pour activer l’avance immédiate du crédit d’impôt (vous ne payez que la moitié). Votre créneau est confirmé dès qu’elle a tout validé avec vous.'
        : 'Vous allez recevoir votre facture avec un lien de paiement. Votre créneau est confirmé dès le paiement reçu.';
    return {
        subject: `Votre créneau est réservé pour 24 h : ${slot}`,
        html: layout('Créneau réservé', `<h1 style="font-size:20px;margin:0 0 8px;">Merci ${esc(firstName)} !</h1>
<p style="margin:0 0 12px;">Votre créneau <strong>${esc(slot)}</strong> est réservé pour vous pendant 24 h.</p>
<p style="margin:0;color:#57534e;">${esc(next)}</p>`)
    };
}
