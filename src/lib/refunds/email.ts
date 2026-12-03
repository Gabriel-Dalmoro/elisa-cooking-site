import type { Refund, RefundSettings } from '../db/refunds';
import { euros, frDate } from './pdf';
import { brandTextEmail } from '../brand/email';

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

/** Elisa's message, in the brand frame (it's from her, so no big title: her words first). */
export function refundHtml(message: string): string {
    return brandTextEmail(message, { preheader: 'Votre demande de remboursement des courses et le guide de réchauffage de vos plats.', footer: 'Pièces jointes : la demande de remboursement (avec les tickets) et le guide de réchauffage.' });
}
