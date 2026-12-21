import { getSupabaseAdmin } from '../supabase/admin';
import { isTestEnvironment } from '../testMode';
import { sendEmail } from '../email';
import { brandTextEmail } from '../brand/email';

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
            html: brandTextEmail(input.message, { kind: 'Retour sur l’app', title: input.authorName, subtitle: `${input.authorRole} · page ${input.page}`, footer: esc(input.userAgent) })
        });
        notified = notified || mail.sent;
    }
    return { saved, notified };
}

// ---------------------------------------------------------------- the developer's to-do list (Usage page)

/** new = Pas commencé, seen = En cours, done = Fait (the values already allowed by migration 013). */
export type FeedbackStatus = 'new' | 'seen' | 'done';
export interface FeedbackItem { id: string; staffId: string | null; authorName: string; page: string; message: string; status: FeedbackStatus; createdAt: string }

/** Every message from the team, newest first, whatever the period: nothing gets lost until it's done. */
export async function listFeedbackItems(): Promise<FeedbackItem[]> {
    const { data, error } = await getSupabaseAdmin()
        .from('feedback')
        .select('id, staff_id, author_name, page, message, status, created_at')
        .eq('is_test', false)
        .order('created_at', { ascending: false })
        .limit(1000);
    if (error) throw new Error(error.message);
    return (data as { id: string; staff_id: string | null; author_name: string | null; page: string | null; message: string; status: string; created_at: string }[]).map(r => ({
        id: r.id, staffId: r.staff_id, authorName: r.author_name || '—', page: r.page || '', message: r.message,
        status: r.status === 'seen' || r.status === 'done' ? r.status : 'new', createdAt: r.created_at
    }));
}

export async function setFeedbackStatus(id: string, status: FeedbackStatus): Promise<void> {
    if (!UUID.test(id)) throw new Error('Unknown message');
    const { error } = await getSupabaseAdmin().from('feedback').update({ status }).eq('id', id);
    if (error) throw new Error(error.message);
}
