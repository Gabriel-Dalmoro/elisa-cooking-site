import { getSupabaseAdmin } from '../supabase/admin';
import { isTestEnvironment } from '../testMode';
import { BUSINESS_ID } from '../db/booking';
import { decryptSecret, encryptSecret } from './crypto';
import { accessToken, buildMime, GmailAuthError, revoke, sendRaw } from './gmail';

/**
 * The outbox: every e-mail the app sends is saved first, then sent through the business's Gmail,
 * with its status, tries and error. A failed e-mail is tried again later (after 5 min, 30 min,
 * 2 h, 12 h), each time the E-mails page is opened and by the daily job (/api/cron/outbox).
 *
 * On a preview (test mode) nothing leaves: messages are kept with the status « test », except the
 * « test » e-mail the account sends to itself, to check the connection.
 */

const db = () => getSupabaseAdmin();
const BUCKET = 'mail';
const RETRY_MINUTES = [5, 30, 120, 720];

export type OutboxStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'test';

export interface OutboxMessage {
    id: string;
    kind: string;
    relatedId: string | null;
    toEmail: string;
    toName: string | null;
    subject: string;
    status: OutboxStatus;
    attempts: number;
    lastError: string | null;
    nextAttemptAt: string | null;
    fromEmail: string | null;
    attachmentNames: string[];
    isTest: boolean;
    createdAt: string;
    sentAt: string | null;
}

interface Row {
    id: string; kind: string; related_id: string | null; to_email: string; to_name: string | null; reply_to: string | null;
    subject: string; html: string; text_body: string | null; attachments: { fileName: string; mimeType: string; path: string }[];
    status: OutboxStatus; attempts: number; last_error: string | null; next_attempt_at: string | null;
    provider_message_id: string | null; from_email: string | null; is_test: boolean; created_at: string; sent_at: string | null;
}

const toMessage = (r: Row): OutboxMessage => ({
    id: r.id, kind: r.kind, relatedId: r.related_id, toEmail: r.to_email, toName: r.to_name, subject: r.subject,
    status: r.status, attempts: r.attempts, lastError: r.last_error, nextAttemptAt: r.next_attempt_at,
    fromEmail: r.from_email, attachmentNames: (r.attachments || []).map(a => a.fileName), isTest: r.is_test,
    createdAt: r.created_at, sentAt: r.sent_at
});

function explain(message: string): string {
    if (/outbound_messages|mail_accounts/.test(message) && /exist|schema cache/i.test(message)) {
        return 'Lancez la migration 015 dans Supabase pour activer les e-mails.';
    }
    return message;
}

// ---------------------------------------------------------------- the connected Gmail account

export interface MailAccount { email: string; connectedAt: string; lastError: string | null; demo: boolean }

// A preview without the Google setup gets a pretend Gmail, to try the whole flow (nothing is sent)
const DEMO_TOKEN = 'demo';

export async function getMailAccount(): Promise<MailAccount | null> {
    const { data, error } = await db().from('mail_accounts').select('email, connected_at, last_error, refresh_token_enc').eq('business_id', BUSINESS_ID).maybeSingle();
    if (error) throw new Error(explain(error.message));
    if (!data) return null;
    const d = data as { email: string; connected_at: string; last_error: string | null; refresh_token_enc: string };
    return { email: d.email, connectedAt: d.connected_at, lastError: d.last_error, demo: d.refresh_token_enc === DEMO_TOKEN };
}

/** Preview only: a pretend Gmail connection (no Google), so every screen can be tried. */
export async function connectDemoAccount(email: string, connectedBy: string | null): Promise<void> {
    if (!isTestEnvironment()) throw new Error('Le mode démo n’existe que sur un aperçu.');
    const { error } = await db().from('mail_accounts').upsert({
        business_id: BUSINESS_ID, provider: 'gmail', email, refresh_token_enc: DEMO_TOKEN, scope: 'demo',
        connected_by: connectedBy && UUID.test(connectedBy) ? connectedBy : null,
        connected_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString()
    }, { onConflict: 'business_id' });
    if (error) throw new Error(explain(error.message));
}

export async function saveMailAccount(input: { email: string; refreshToken: string; scope: string; connectedBy: string | null }): Promise<void> {
    const { error } = await db().from('mail_accounts').upsert({
        business_id: BUSINESS_ID, provider: 'gmail', email: input.email, refresh_token_enc: encryptSecret(input.refreshToken),
        scope: input.scope, connected_by: input.connectedBy, connected_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString()
    }, { onConflict: 'business_id' });
    if (error) throw new Error(explain(error.message));
}

export async function disconnectMailAccount(): Promise<void> {
    const { data } = await db().from('mail_accounts').select('refresh_token_enc').eq('business_id', BUSINESS_ID).maybeSingle();
    if (data && (data as { refresh_token_enc: string }).refresh_token_enc !== DEMO_TOKEN) {
        try { await revoke(decryptSecret((data as { refresh_token_enc: string }).refresh_token_enc)); } catch { /* already unusable */ }
    }
    const { error } = await db().from('mail_accounts').delete().eq('business_id', BUSINESS_ID);
    if (error) throw new Error(explain(error.message));
}

async function sendingAccount(): Promise<{ email: string; token: string }> {
    const { data, error } = await db().from('mail_accounts').select('email, refresh_token_enc').eq('business_id', BUSINESS_ID).maybeSingle();
    if (error) throw new Error(explain(error.message));
    if (!data) throw new GmailAuthError('Gmail n’est pas connecté (page E-mails).');
    const a = data as { email: string; refresh_token_enc: string };
    if (a.refresh_token_enc === DEMO_TOKEN) return { email: a.email, token: DEMO_TOKEN };
    return { email: a.email, token: await accessToken(decryptSecret(a.refresh_token_enc)) };
}

// ---------------------------------------------------------------- queue and send

export interface NewMessage {
    kind: string;
    relatedId?: string;
    to: string | string[];   // several addresses: one e-mail to all of them
    toName?: string;
    replyTo?: string;
    subject: string;
    html: string;
    text?: string;
    attachments?: { fileName: string; mimeType: string; content: Uint8Array }[];
    createdBy?: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Saves the e-mail in the outbox, then tries to send it right away. Returns it, with its status. */
export async function sendMail(input: NewMessage): Promise<OutboxMessage> {
    const { data, error } = await db().from('outbound_messages').insert({
        kind: input.kind, related_id: input.relatedId || null,
        to_email: (Array.isArray(input.to) ? input.to : [input.to]).map(e => e.trim()).filter(Boolean).join(', '), to_name: input.toName || null,
        reply_to: input.replyTo || null, subject: input.subject, html: input.html, text_body: input.text || null,
        is_test: isTestEnvironment(), created_by: input.createdBy && UUID.test(input.createdBy) ? input.createdBy : null
    }).select('id').single();
    if (error) throw new Error(explain(error.message));
    const id = (data as { id: string }).id;

    if (input.attachments?.length) {
        const stored = [];
        for (const a of input.attachments) {
            const path = `${BUSINESS_ID}/${id}/${a.fileName.replace(/[^\w.\-]+/g, '_')}`;
            const up = await db().storage.from(BUCKET).upload(path, Buffer.from(a.content), { contentType: a.mimeType, upsert: true });
            if (up.error) throw new Error(`Pièce jointe non enregistrée : ${up.error.message}. Migration 015 lancée ?`);
            stored.push({ fileName: a.fileName, mimeType: a.mimeType, path });
        }
        await db().from('outbound_messages').update({ attachments: stored }).eq('id', id);
    }
    return deliver(id);
}

/** Sends one message from the outbox (first try or a new try). */
export async function deliver(id: string): Promise<OutboxMessage> {
    const { data, error } = await db().from('outbound_messages').select('*').eq('id', id).single();
    if (error) throw new Error(explain(error.message));
    const row = data as Row;
    if (row.status === 'sent' || row.status === 'test') return toMessage(row);

    // Taken by this try (two tries at once can't both send it)
    const claim = await db().from('outbound_messages').update({ status: 'sending', updated_at: new Date().toISOString() })
        .eq('id', id).in('status', ['queued', 'failed']).select('id');
    if (claim.error) throw new Error(explain(claim.error.message));
    if (!claim.data?.length) return toMessage(row);

    const now = () => new Date().toISOString();
    try {
        // Preview: « Simuler un échec » fails once, then works on « Réessayer »
        if (isTestEnvironment() && row.kind === 'demo_fail' && row.attempts === 0) throw new Error('Échec simulé (aperçu) : touchez « Réessayer ».');
        // Preview: only the connection test (to the account itself) leaves; everything else stops here
        if (isTestEnvironment() && row.kind !== 'test') {
            await finish(id, { status: 'test', sent_at: now(), last_error: null, next_attempt_at: null });
            return afterSent(id);
        }
        const account = await sendingAccount();
        if (row.kind === 'test' && row.to_email.toLowerCase() !== account.email) throw new Error('Un e-mail de test ne part que vers le compte connecté.');
        // Demo Gmail: the test « leaves » without Google
        if (account.token === DEMO_TOKEN) {
            await finish(id, { status: 'test', from_email: account.email, sent_at: now(), last_error: null, next_attempt_at: null, attempts: row.attempts + 1 });
            return afterSent(id);
        }
        const attachments = [];
        for (const a of row.attachments || []) {
            const file = await db().storage.from(BUCKET).download(a.path);
            if (file.error || !file.data) throw new Error(`Pièce jointe introuvable : ${a.fileName}`);
            attachments.push({ fileName: a.fileName, mimeType: a.mimeType, content: Buffer.from(await file.data.arrayBuffer()) });
        }
        const businessName = await db().from('businesses').select('name').eq('id', BUSINESS_ID).maybeSingle();
        const raw = buildMime({
            from: { email: account.email, name: (businessName.data as { name?: string } | null)?.name || undefined },
            // Several addresses: each one on its own (a name only when there is one address)
            to: (() => {
                const list = row.to_email.split(',').map(e => e.trim()).filter(Boolean);
                return list.length === 1 ? { email: list[0], name: row.to_name || undefined } : list.map(email => ({ email }));
            })(),
            replyTo: row.reply_to || undefined,
            subject: row.subject, html: row.html, text: row.text_body || undefined, attachments
        });
        const providerId = await sendRaw(account.token, raw);
        await finish(id, { status: 'sent', from_email: account.email, provider_message_id: providerId, sent_at: now(), last_error: null, next_attempt_at: null, attempts: row.attempts + 1 });
        await db().from('mail_accounts').update({ last_error: null }).eq('business_id', BUSINESS_ID);
        return afterSent(id);
    } catch (e) {
        const message = e instanceof Error ? e.message : 'Erreur inconnue';
        const attempts = row.attempts + 1;
        // A Gmail access problem won't fix itself: no automatic retry until Gmail is reconnected
        const retryIn = e instanceof GmailAuthError ? null : RETRY_MINUTES[attempts - 1];
        await finish(id, {
            status: 'failed', attempts, last_error: message,
            next_attempt_at: retryIn ? new Date(Date.now() + retryIn * 60000).toISOString() : null
        });
        if (e instanceof GmailAuthError) await db().from('mail_accounts').update({ last_error: message }).eq('business_id', BUSINESS_ID);
        const { data: after } = await db().from('outbound_messages').select('*').eq('id', id).single();
        return toMessage(after as Row);
    }
}

async function finish(id: string, patch: Record<string, unknown>) {
    const { error } = await db().from('outbound_messages').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw new Error(explain(error.message));
}

/** What happens once an e-mail has left, per kind (e.g. the refund becomes « envoyé »). */
async function afterSent(id: string): Promise<OutboxMessage> {
    const { data } = await db().from('outbound_messages').select('*').eq('id', id).single();
    const msg = toMessage(data as Row);
    if (msg.kind === 'grocery_refund' && msg.relatedId) {
        const { setRefundStatus } = await import('../db/refunds');
        await setRefundStatus(msg.relatedId, 'sent').catch(() => undefined);
    }
    return msg;
}

/** Tries again the failed e-mails whose time has come (or all of them, after reconnecting Gmail). */
export async function retryDue(opts: { includeAuthErrors?: boolean } = {}): Promise<number> {
    let q = db().from('outbound_messages').select('id').eq('status', 'failed').eq('business_id', BUSINESS_ID).limit(20);
    q = opts.includeAuthErrors ? q.gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()) : q.lte('next_attempt_at', new Date().toISOString());
    const { data, error } = await q;
    if (error) return 0;
    let sent = 0;
    for (const { id } of data as { id: string }[]) {
        const m = await deliver(id).catch(() => null);
        if (m && (m.status === 'sent' || m.status === 'test')) sent++;
    }
    return sent;
}

export async function listMessages(limit = 100): Promise<OutboxMessage[]> {
    let q = db().from('outbound_messages').select('*').eq('business_id', BUSINESS_ID).order('created_at', { ascending: false }).limit(limit);
    if (!isTestEnvironment()) q = q.eq('is_test', false);
    const { data, error } = await q;
    if (error) throw new Error(explain(error.message));
    return (data as Row[]).map(toMessage);
}

/** The latest e-mail about something (e.g. a refund), to show its status next to it. */
export async function latestFor(kind: string, relatedIds: string[]): Promise<Map<string, OutboxMessage>> {
    const map = new Map<string, OutboxMessage>();
    if (!relatedIds.length) return map;
    const { data, error } = await db().from('outbound_messages').select('*').eq('kind', kind).in('related_id', relatedIds).order('created_at', { ascending: true });
    if (error) return map;
    for (const r of data as Row[]) map.set(r.related_id!, toMessage(r));
    return map;
}
