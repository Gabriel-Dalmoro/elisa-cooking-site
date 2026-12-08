import { brandEmail, emailButton, emailParagraphs } from '../brand/email';
import { emailConfigured, sendEmail } from '../email';
import { mailLive } from '../features';
import { getMailAccount, sendMail } from '../mail/outbox';
import { isTestEnvironment } from '../testMode';
import { RESET_HOURS, WELCOME_DAYS } from './auth';

/**
 * The client space's e-mails (welcome, new password), in the brand frame. Sent from the business
 * Gmail when it is connected (outbox, retried by the daily cron), else through Resend when set up.
 * On a preview, nothing leaves: the e-mail shows in the E-mails page as « test ».
 * The admin always gets the link too, so Elisa can also send it by WhatsApp.
 */
export interface Sent { sent: boolean; how: 'gmail' | 'resend' | 'test' | 'none' }

async function deliver(kind: string, to: string, subject: string, html: string, text: string): Promise<Sent> {
    try {
        const account = mailLive() ? await getMailAccount().catch(() => null) : null;
        if (account && !account.lastError) {
            const m = await sendMail({ kind, to, subject, html, text });
            return { sent: m.status === 'sent' || m.status === 'test', how: m.status === 'test' ? 'test' : 'gmail' };
        }
        if (isTestEnvironment()) return { sent: false, how: 'test' };
        if (emailConfigured()) {
            const r = await sendEmail({ to, subject, html });
            return { sent: r.sent, how: r.sent ? 'resend' : 'none' };
        }
    } catch (e) {
        console.error('[client space mail]', e instanceof Error ? e.message : e);
    }
    return { sent: false, how: 'none' };
}

export function welcomeEmail(firstName: string, url: string, cook: string) {
    const subject = 'Votre espace Elisa Batch Cooking est prêt';
    const text = `Bonjour ${firstName},\n\nVotre espace est prêt : vos plats, vos coups de cœur et vos séances, au même endroit.\n\nChoisissez votre mot de passe ici (lien valable ${WELCOME_DAYS} jours) :\n${url}\n\nÀ bientôt,\n${cook}`;
    const html = brandEmail({
        preheader: 'Choisissez votre mot de passe pour ouvrir votre espace.',
        kind: 'Mon espace', title: `Bienvenue, ${firstName}`,
        rows: `<tr><td style="padding:18px 32px 0 32px;">${emailParagraphs(`Votre espace est prêt : vos plats, vos coups de cœur et vos séances, au même endroit.\n\nIl vous reste une étape : choisir votre mot de passe.`)}
            ${emailButton(url, 'Choisir mon mot de passe')}
            ${emailParagraphs(`Ce lien est valable ${WELCOME_DAYS} jours.\n\nÀ bientôt,\n${cook}`)}</td></tr>`,
        footer: 'Vous recevez cet e-mail car vous êtes client(e) d’Elisa Batch Cooking.'
    });
    return { subject, html, text };
}

export function resetEmail(firstName: string, url: string) {
    const subject = 'Votre nouveau mot de passe';
    const text = `Bonjour ${firstName},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable ${RESET_HOURS} heure) :\n${url}\n\nVous n’avez rien demandé ? Ignorez cet e-mail : rien ne change.`;
    const html = brandEmail({
        preheader: 'Choisissez un nouveau mot de passe.',
        kind: 'Mon espace', title: 'Nouveau mot de passe',
        rows: `<tr><td style="padding:18px 32px 0 32px;">${emailParagraphs(`Bonjour ${firstName || ''},\n\nPour choisir un nouveau mot de passe, touchez le bouton ci-dessous.`)}
            ${emailButton(url, 'Choisir un nouveau mot de passe')}
            ${emailParagraphs(`Ce lien est valable ${RESET_HOURS} heure et ne sert qu’une fois.\n\nVous n’avez rien demandé ? Ignorez cet e-mail : rien ne change.`)}</td></tr>`
    });
    return { subject, html, text };
}

export async function sendWelcome(to: string, firstName: string, url: string, cook: string): Promise<Sent> {
    const m = welcomeEmail(firstName, url, cook);
    return deliver('client_welcome', to, m.subject, m.html, m.text);
}

export async function sendReset(to: string, firstName: string, url: string): Promise<Sent> {
    const m = resetEmail(firstName, url);
    return deliver('client_reset', to, m.subject, m.html, m.text);
}
