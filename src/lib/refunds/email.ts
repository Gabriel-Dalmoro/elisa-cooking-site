import type { Refund, RefundSettings } from '../db/refunds';
import { euros, frDate } from './pdf';

/** The e-mail that goes with the document, in Elisa's voice. `message` is what she can edit. */
export function defaultRefundMessage(refund: Refund, s: RefundSettings): string {
    const first = refund.clientName.trim().split(/\s+/)[0] || '';
    return [
        `Bonjour ${first},`,
        '',
        `Voici la demande de remboursement des courses pour la séance du ${frDate(refund.sessionDate)} : ${euros(refund.total)}. Le détail et le ticket de caisse sont dans le document joint.`,
        '',
        `Merci de faire le virement sous 48 heures${s.iban ? ` sur ce compte : ${s.iban}` : ''}, en indiquant la référence ${refund.reference}.`,
        '',
        'Belle journée,',
        s.signatureName || s.businessName
    ].join('\n');
}

export function refundSubject(refund: Refund): string {
    return `Remboursement des courses – séance du ${frDate(refund.sessionDate)}`;
}

const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function refundHtml(message: string): string {
    const body = message.split(/\n{2,}/).map(p => `<p style="margin:0 0 14px;">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:24px 16px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1c1917;font-size:15px;line-height:1.6;"><div style="max-width:560px;">${body}</div></body></html>`;
}
