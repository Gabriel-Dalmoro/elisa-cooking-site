import { getSupabaseAdmin } from '../supabase/admin';
import { isTestEnvironment } from '../testMode';
import { sendEmail } from '../email';
import { brandTextEmail } from '../brand/email';
import { appMailReady, developerEmails } from '../mail/appMail';
import { sendMail } from '../mail/outbox';

/**
 * Feedback from the team while the app is being built: saved in the database, then sent to the
 * person building the app — to FEEDBACK_WEBHOOK_URL (e.g. an n8n webhook → e-mail / WhatsApp) and,
 * once an e-mail service is set up, by e-mail to FEEDBACK_EMAIL. Both are optional env variables.
 */
export interface FeedbackInput {
    staffId: string | null;
    authorName: string;
    authorRole: string;
    page: string;
    message: string;
    userAgent: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export async function saveFeedback(input: FeedbackInput): Promise<{ saved: boolean; notified: boolean }> {
    const isTest = isTestEnvironment();
    let saved = false;
    try {
        const { error } = await getSupabaseAdmin().from('feedback').insert({
            staff_id: input.staffId && UUID.test(input.staffId) ? input.staffId : null,
            author_name: input.authorName,
            author_role: input.authorRole,
            page: input.page,
            message: input.message,
            user_agent: input.userAgent,
            is_test: isTest
        });
        if (error) throw new Error(error.message);
        saved = true;
    } catch (e) {
        console.error('[feedback] not saved (migration 013 run?):', e instanceof Error ? e.message : e);
    }

    let notified = false;
    const html = () => brandTextEmail(input.message, { kind: 'Retour sur l’app', title: input.authorName, subtitle: `${input.authorRole} · page ${input.page}`, footer: esc(input.userAgent) });

    // From the app's connected Gmail (outbox) to the developer, when e-mail is on: n8n not needed
    const dev = developerEmails();
    if (dev.length && await appMailReady()) {
        try {
            const m = await sendMail({
                kind: 'feedback', to: dev, createdBy: input.staffId,
                subject: `💬 Retour de ${input.authorName}${isTest ? ' (TEST)' : ''}`,
                html: html(), text: `${input.authorName} (${input.authorRole}), page ${input.page} :\n\n${input.message}`
            });
            if (m.status !== 'failed') return { saved, notified: true };
        } catch (e) {
            console.error('[feedback] app e-mail failed, trying n8n:', e instanceof Error ? e.message : e);
        }
    }

    const hook = process.env.FEEDBACK_WEBHOOK_URL;
    if (hook) {
        try {
            const res = await fetch(hook, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'app_feedback', environment: isTest ? 'test' : 'live', ...input, createdAt: new Date().toISOString() }),
                signal: AbortSignal.timeout(8000)
            });
            notified = res.ok;
        } catch (e) {
            console.error('[feedback] webhook failed:', e instanceof Error ? e.message : e);
        }
    }
    const to = process.env.FEEDBACK_EMAIL;
    if (to) {
        const mail = await sendEmail({
            to,
            subject: `Retour de ${input.authorName} sur l’app`,
            html: html()
        });
        notified = notified || mail.sent;
    }
    return { saved, notified };
}
