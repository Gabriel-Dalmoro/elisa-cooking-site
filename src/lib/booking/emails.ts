import { emailConfigured, layout, leadTable, sendEmail, type LeadEmailData } from '../email';
import { emailButton, esc } from '../brand/email';
import { appMailReady } from '../mail/appMail';
import { sendMail } from '../mail/outbox';
import { isTestEnvironment } from '../testMode';

/**
 * The booking e-mails. Every booking is a request: the client is told the team answers within
 * 24 h; Elisa accepts (and picks who cooks) or refuses. Sent from the connected Gmail through the
 * outbox (E-mails page) when it's set up; else through Resend if configured; else not at all.
 * Never blocks the booking.
 */
export async function sendBookingMail(input: { kind: string; relatedId: string; to: string; subject: string; html: string; replyTo?: string }): Promise<void> {
    if (!input.to) return;
    try {
        if (await appMailReady()) {
            await sendMail({ kind: input.kind, relatedId: input.relatedId, to: input.to, subject: input.subject, html: input.html, replyTo: input.replyTo });
        } else if (!isTestEnvironment() && emailConfigured()) {
            await sendEmail({ to: input.to, subject: input.subject, html: input.html, replyTo: input.replyTo });
        }
    } catch (error) {
        console.error(`[booking mail] ${input.kind}:`, error instanceof Error ? error.message : error);
    }
}

export type Zone = 'inside' | 'outside' | 'unknown';

const p = (text: string) => `<p style="margin:0 0 12px;">${text}</p>`;

/** To the client, right after they picked a date. */
export function requestReceivedEmail(firstName: string, slot: string, zone: Zone, avanceImmediate: boolean) {
    const zoneLine = zone === 'outside'
        ? p('Votre adresse est un peu en dehors de notre zone habituelle : nous regardons ce qui est possible et revenons vers vous.')
        : '';
    const ai = avanceImmediate
        ? p('Vous avez choisi l’avance immédiate du crédit d’impôt : nous vous guiderons pour l’activer (vous ne payez que la moitié).')
        : '';
    return {
        subject: `Demande bien reçue : ${slot}`,
        html: layout('Demande de réservation', `Merci ${esc(firstName)} !`,
            p(`Votre demande pour <strong>${esc(slot)}</strong> est bien reçue.`) + zoneLine +
            p('<strong>L’équipe vous confirme sous 24 h</strong>, par e-mail.') + ai +
            '<p style="margin:0;">À très vite,<br>Elisa</p>')
    };
}

/** To Elisa: a new request to accept or refuse. */
export function newRequestEmail(l: LeadEmailData, slot: string, zone: Zone, adminUrl: string) {
    const zoneText = zone === 'outside' ? ' · ⚠️ hors zone habituelle' : zone === 'inside' ? ' · dans la zone' : '';
    return {
        subject: `📅 Demande de réservation : ${l.name}, ${slot}`,
        html: layout('Demande de réservation', `${esc(l.name)} : ${esc(slot)}`,
            p(`À accepter ou refuser <strong>sous 24 h</strong> (c’est ce qui a été promis au client)${esc(zoneText)}.`) +
            leadTable(l) + `<p style="margin:20px 0 0;">${emailButton(adminUrl, 'Répondre')}</p>`)
    };
}

/** To the client: Elisa accepted. */
export function acceptedEmail(firstName: string, slot: string, recurring: string | null, invoiceFollows: boolean) {
    return {
        subject: `C’est confirmé : ${slot} ✅`,
        html: layout('Réservation confirmée', `C’est confirmé, ${esc(firstName)} !`,
            p(`Votre séance de batch cooking est réservée : <strong>${esc(slot)}</strong>${recurring ? `, puis ${esc(recurring)}` : ''}.`) +
            (invoiceFollows ? p('Vous allez recevoir votre facture avec le lien de paiement dans quelques minutes.') : '') +
            p('Avant la séance, vous recevrez un lien pour choisir vos plats parmi le menu de la semaine.') +
            '<p style="margin:0;">J’ai hâte de cuisiner pour vous,<br>Elisa</p>')
    };
}

/** To the client: Elisa refused that date; same link to pick another one. */
export function refusedEmail(firstName: string, slot: string, bookingUrl: string) {
    return {
        subject: `Votre demande du ${slot} : choisissons une autre date`,
        html: layout('Demande de réservation', `Bonjour ${esc(firstName)},`,
            p(`Désolée, <strong>${esc(slot)}</strong> n’est finalement pas possible pour nous.`) +
            p('Choisissez une autre date en un clic, elle sera confirmée sous 24 h :') +
            `<p style="margin:16px 0;">${emailButton(bookingUrl, 'Choisir une autre date')}</p>` +
            '<p style="margin:0;">Merci de votre compréhension,<br>Elisa</p>')
    };
}

export const RECURRING_LABEL: Record<number, string> = { 1: 'chaque semaine', 2: 'toutes les deux semaines', 4: 'toutes les quatre semaines' };
