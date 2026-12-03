import type { Refund, RefundSettings } from '../db/refunds';
import { euros, frDate } from './pdf';

/** The e-mail that goes with the document, in Elisa's voice. `message` is what she can edit. */
export function defaultRefundMessage(refund: Refund, s: RefundSettings): string {
    // « Bonjour Marie, » · for a couple, « Bonjour, »
    const first = refund.recipients.length > 1 ? '' : refund.clientName.trim().split(/\s+/)[0] || '';
    return [
        first ? `Bonjour ${first},` : 'Bonjour,',
        '',
        `Voici la demande de remboursement des courses pour la séance du ${frDate(refund.sessionDate)} : ${euros(refund.total)}. Le détail et ${refund.receipts.length > 1 ? 'les tickets de caisse sont' : 'le ticket de caisse est'} dans le document joint, avec le guide pour conserver et réchauffer vos plats.`,
        '',
        `Merci de faire le virement sous 48 heures${s.iban ? ` sur ce compte : ${s.iban}` : ''}.`,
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
