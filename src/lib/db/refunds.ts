import { getSupabaseAdmin } from '../supabase/admin';
import { isTestEnvironment } from '../testMode';
import { listSessions } from './sessions';
import type { BookingSession } from '../types/cooking-ops';
import { listClients } from './clients';
import { BUSINESS_ID } from './booking';

/**
 * Grocery refunds (migration 014): after each session, the groceries Elisa paid for the client,
 * asked back with her « Demande de remboursement de frais avancés » and the receipt attached.
 * Groceries are not part of the service price (paid back at cost, not taxable, no tax credit).
 */

export type RefundStatus = 'draft' | 'sent' | 'paid';

export interface Refund {
    id: string;
    sessionId: string | null;
    clientId: string | null;
    clientName: string;
    clientEmail: string;
    sessionDate: string;
    shop: string;
    groceriesAmount: number;
    pastryAmount: number | null;
    travelAmount: number | null;
    total: number;
    reference: string;
    hasReceipt: boolean;
    receiptPath: string | null;
    receipts: Receipt[];      // one or more (migration 016); before it, the one photo of the refund
    recipients: string[];     // everyone it goes to (husband and wife…)
    status: RefundStatus;
    sentAt: string | null;
    paidAt: string | null;
    pdfDownloadedAt: string | null;
    isTest: boolean;
    createdAt: string;
}

export interface Receipt { id: string; shop: string; amount: number; hasPhoto: boolean; path: string | null }

export interface RefundSettings {
    businessName: string;
    legalName: string;
    signatureName: string;
    address: string;
    phone: string;
    contactEmail: string;
    iban: string;
    bic: string;
    terms: string;
}

import { DEFAULT_REFUND_TERMS } from '../refunds/terms';
import { ELISA_REFUND_DEFAULTS as D } from '../refunds/defaults';
export { DEFAULT_REFUND_TERMS };

/** A session that has taken place, with its refund if one was started. */
export interface RefundRow {
    sessionId: string;
    sessionDate: string;
    timeSlot: string;
    clientId: string;
    clientName: string;
    clientEmail: string;
    assignedTo: string | null;
    refund: Refund | null;
}

interface DbRefund {
    id: string; session_id: string | null; client_id: string | null; client_name: string; client_email: string | null;
    session_date: string; shop: string | null; groceries_amount: string | number; pastry_amount: string | number | null;
    travel_amount: string | number | null; total: string | number; reference: string; receipt_path: string | null;
    status: RefundStatus; sent_at: string | null; paid_at: string | null; pdf_downloaded_at?: string | null; is_test: boolean; created_at: string;
    recipients?: string[] | null;
}
interface DbReceipt { id: string; refund_id: string; position: number; shop: string | null; amount: string | number; receipt_path: string | null }

const num = (v: string | number | null) => (v === null || v === undefined ? null : Number(v));
const BUCKET = 'receipts';
const db = () => getSupabaseAdmin();

function toRefund(r: DbRefund): Refund {
    return {
        id: r.id, sessionId: r.session_id, clientId: r.client_id, clientName: r.client_name, clientEmail: r.client_email || '',
        sessionDate: r.session_date, shop: r.shop || '', groceriesAmount: Number(r.groceries_amount),
        pastryAmount: num(r.pastry_amount), travelAmount: num(r.travel_amount), total: Number(r.total),
        reference: r.reference, hasReceipt: Boolean(r.receipt_path), receiptPath: r.receipt_path,
        // Until the receipts are loaded: the refund's own photo (refunds made before migration 016)
        receipts: [{ id: `legacy-${r.id}`, shop: r.shop || '', amount: Number(r.groceries_amount), hasPhoto: Boolean(r.receipt_path), path: r.receipt_path }],
        recipients: r.recipients?.length ? r.recipients : r.client_email ? [r.client_email] : [],
        status: r.status, sentAt: r.sent_at, paidAt: r.paid_at, pdfDownloadedAt: r.pdf_downloaded_at ?? null, isTest: r.is_test, createdAt: r.created_at
    };
}

function explain(message: string): string {
    if (/grocery_refunds|legal_name|refund_terms/.test(message) && /exist|schema cache|column/i.test(message)) {
        return 'Lancez la migration 014 dans Supabase pour activer les remboursements.';
    }
    return message;
}

// ---------------------------------------------------------------- settings

export async function getRefundSettings(): Promise<RefundSettings> {
    const { data, error } = await db().from('businesses')
        .select('name, legal_name, signature_name, address, phone, contact_email, iban, bic, refund_terms')
        .eq('id', BUSINESS_ID).maybeSingle();
    if (error) throw new Error(explain(error.message));
    const b = (data || {}) as Record<string, string | null>;
    return {
        businessName: b.name || D.businessName,
        legalName: b.legal_name || D.legalName,
        signatureName: b.signature_name || D.signatureName,
        address: b.address || D.address,
        phone: b.phone || D.phone,
        contactEmail: b.contact_email || D.contactEmail,
        iban: b.iban || D.iban,
        bic: b.bic || D.bic,
        terms: b.refund_terms || DEFAULT_REFUND_TERMS
    };
}

export async function saveRefundSettings(s: Partial<RefundSettings>): Promise<void> {
    const clean = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
    const row: Record<string, string | undefined> = {
        legal_name: clean(s.legalName),
        signature_name: clean(s.signatureName),
        address: clean(s.address),
        phone: clean(s.phone, 40),
        contact_email: clean(s.contactEmail),
        iban: clean(s.iban, 50)?.toUpperCase().replace(/\s+/g, ' '),
        bic: clean(s.bic, 20)?.toUpperCase(),
        refund_terms: clean(s.terms, 2000)
    };
    Object.keys(row).forEach(k => row[k] === undefined && delete row[k]);
    const { error } = await db().from('businesses').update(row).eq('id', BUSINESS_ID);
    if (error) throw new Error(explain(error.message));
}

/** A chef's own details on their documents (migration 023). The brand and the terms stay the business's. */
export type CookDetails = Pick<RefundSettings, 'signatureName' | 'legalName' | 'phone' | 'contactEmail' | 'address' | 'iban' | 'bic'>;
const COOK_KEYS: (keyof CookDetails)[] = ['signatureName', 'legalName', 'phone', 'contactEmail', 'address', 'iban', 'bic'];
const needs023 = (m: string) => (/document_details/.test(m) ? 'Lancez la migration 023 dans Supabase.' : m);

function cleanDetails(s: Partial<CookDetails>): CookDetails {
    const v = (x: unknown, max = 300) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
    return {
        signatureName: v(s.signatureName), legalName: v(s.legalName), phone: v(s.phone, 40), contactEmail: v(s.contactEmail),
        address: v(s.address), iban: v(s.iban, 50).toUpperCase().replace(/\s+/g, ' '), bic: v(s.bic, 20).toUpperCase()
    };
}

export async function getChefDetails(userId: string): Promise<{ details: CookDetails; displayName: string; role: 'owner' | 'chef' } | null> {
    const { data, error } = await db().from('staff').select('role, display_name, document_details').eq('user_id', userId).maybeSingle();
    if (error) {
        // Before migration 023: no details yet
        const { data: d2 } = await db().from('staff').select('role, display_name').eq('user_id', userId).maybeSingle();
        if (!d2) return null;
        const r = d2 as { role: string; display_name: string | null };
        return { details: cleanDetails({ signatureName: r.display_name || '' }), displayName: r.display_name || '', role: r.role === 'owner' ? 'owner' : 'chef' };
    }
    if (!data) return null;
    const r = data as { role: string; display_name: string | null; document_details: Partial<CookDetails> | null };
    const details = cleanDetails(r.document_details || {});
    if (!details.signatureName) details.signatureName = r.display_name || '';
    return { details, displayName: r.display_name || '', role: r.role === 'owner' ? 'owner' : 'chef' };
}

export async function saveChefDetails(userId: string, s: Partial<CookDetails>): Promise<void> {
    const { error } = await db().from('staff').update({ document_details: cleanDetails(s) }).eq('user_id', userId).eq('role', 'chef');
    if (error) throw new Error(needs023(error.message));
}

/**
 * Whose details go on a session's refund: the chef who cooked it (their bank: they advanced the
 * groceries), else the business's (Elisa). Never Elisa's bank on a chef's refund.
 */
export async function settingsForCook(assignedTo: string | null): Promise<{ settings: RefundSettings; chef: { userId: string; name: string } | null }> {
    const business = await getRefundSettings();
    if (!assignedTo) return { settings: business, chef: null };
    const cook = await getChefDetails(assignedTo).catch(() => null);
    if (!cook || cook.role === 'owner') return { settings: business, chef: null };
    const own = Object.fromEntries(COOK_KEYS.map(k => [k, cook.details[k]])) as CookDetails;
    return { settings: { ...business, ...own }, chef: { userId: assignedTo, name: cook.displayName } };
}

/** The refund of one session, if any. */
export async function getRefundForSession(sessionId: string): Promise<Refund | null> {
    const { data, error } = await db().from('grocery_refunds').select('*').eq('session_id', sessionId).maybeSingle();
    if (error || !data) return null;
    const r = toRefund(data as DbRefund);
    if (r.isTest && !isTestEnvironment()) return null;
    return (await withReceipts([r]))[0];
}

/** Can a document be sent? (bank details are the one thing it can't go without) */
export function missingSettings(s: Partial<Pick<RefundSettings, 'legalName' | 'iban'>>): string[] {
    const missing: string[] = [];
    if (!s.legalName) missing.push('le nom du titulaire du compte');
    if (!s.iban) missing.push('l’IBAN');
    return missing;
}

// ---------------------------------------------------------------- refunds

/** Puts each refund's receipts on it (keeps the one-photo version when migration 016 isn't run). */
async function withReceipts(refunds: Refund[]): Promise<Refund[]> {
    if (!refunds.length) return refunds;
    const { data, error } = await db().from('grocery_receipts').select('*').in('refund_id', refunds.map(r => r.id)).order('position');
    if (error || !data) return refunds;
    const byRefund = new Map<string, Receipt[]>();
    for (const g of data as DbReceipt[]) {
        const list = byRefund.get(g.refund_id) || [];
        list.push({ id: g.id, shop: g.shop || '', amount: Number(g.amount), hasPhoto: Boolean(g.receipt_path), path: g.receipt_path });
        byRefund.set(g.refund_id, list);
    }
    return refunds.map(r => {
        const receipts = byRefund.get(r.id);
        return receipts ? { ...r, receipts, hasReceipt: receipts.some(x => x.hasPhoto) } : r;
    });
}

/** Sessions of the last `days` days up to today, newest first, each with its refund. */
export async function listRefundRows(todayIso: string, days = 45): Promise<{ rows: RefundRow[]; others: Refund[]; sessions: BookingSession[] }> {
    const from = new Date(Date.parse(`${todayIso}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
    const [sessions, clients, refundsRes] = await Promise.all([
        listSessions(from, todayIso),
        listClients(),
        db().from('grocery_refunds').select('*').gte('session_date', from).order('session_date', { ascending: false })
    ]);
    if (refundsRes.error) throw new Error(explain(refundsRes.error.message));
    const live = !isTestEnvironment();
    const refunds = await withReceipts((refundsRes.data as DbRefund[]).map(toRefund).filter(r => !(live && r.isTest)));
    const bySession = new Map(refunds.filter(r => r.sessionId).map(r => [r.sessionId!, r]));
    const clientById = new Map(clients.map(c => [c.id, c]));

    const rows: RefundRow[] = sessions
        .filter(s => s.clientId) // calendar events matching no client: nothing to ask back
        .map(s => {
            const c = clientById.get(s.clientId);
            return {
                sessionId: s.id, sessionDate: s.dateIso, timeSlot: s.timeSlot, clientId: s.clientId,
                clientName: c?.name || s.clientName, clientEmail: c?.email || '', assignedTo: s.assignedTo ?? null,
                refund: bySession.get(s.id) || null
            };
        })
        .reverse();
    // Refunds whose session is gone (deleted, re-synced): still listed so nothing is lost
    const known = new Set(rows.map(r => r.sessionId));
    const others = refunds.filter(r => !r.sessionId || !known.has(r.sessionId));
    return { rows, others, sessions };
}

export async function getRefund(id: string): Promise<Refund | null> {
    const { data, error } = await db().from('grocery_refunds').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(explain(error.message));
    return data ? (await withReceipts([toRefund(data as DbRefund)]))[0] : null;
}

/** « COURSES-SIMPSON-0112 »: what the client writes on the transfer, so Elisa recognises it. */
export function refundReference(clientName: string, dateIso: string): string {
    const last = clientName.trim().split(/\s+/).pop() || 'CLIENT';
    const word = last.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 12) || 'CLIENT';
    return `COURSES-${word}-${dateIso.slice(8, 10)}${dateIso.slice(5, 7)}`;
}

export interface ReceiptInput {
    id?: string;          // an existing receipt (kept, its photo too unless a new one comes)
    shop: string;
    amount: number;
    photo?: Buffer;       // a new photo (JPEG)
}

export interface RefundInput {
    sessionId: string;
    clientId: string;
    clientName: string;
    recipients: string[];
    sessionDate: string;
    receipts: ReceiptInput[];
    pastryAmount: number | null;
    travelAmount: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates or updates the refund of a session, with its receipts. A refund already sent keeps its status. */
export async function saveRefund(input: RefundInput): Promise<Refund> {
    if (!input.receipts.length) throw new Error('Ajoutez au moins un ticket.');
    const groceries = round2(input.receipts.reduce((sum, r) => sum + r.amount, 0));
    const shops = [...new Set(input.receipts.map(r => r.shop.trim()).filter(Boolean))].join(', ');
    const total = round2(groceries + (input.pastryAmount || 0) + (input.travelAmount || 0));
    const row = {
        session_id: input.sessionId,
        client_id: input.clientId || null,
        client_name: input.clientName,
        client_email: input.recipients[0] || null,
        recipients: input.recipients,
        session_date: input.sessionDate,
        shop: shops || null,
        groceries_amount: groceries,
        pastry_amount: input.pastryAmount === null ? null : round2(input.pastryAmount),
        travel_amount: input.travelAmount === null ? null : round2(input.travelAmount),
        total,
        reference: refundReference(input.clientName, input.sessionDate),
        is_test: isTestEnvironment(),
        updated_at: new Date().toISOString()
    };
    const { data, error } = await db().from('grocery_refunds').upsert(row, { onConflict: 'session_id' }).select('*').single();
    if (error) throw new Error(/recipients/.test(error.message) ? 'Lancez la migration 016 dans Supabase.' : explain(error.message));
    const refund = toRefund(data as DbRefund);

    // The receipts: removed ones go (with their photo), the others are saved in order
    const before = (await withReceipts([refund]))[0].receipts.filter(r => UUID.test(r.id));
    const keep = new Set(input.receipts.map(r => r.id).filter(Boolean));
    const gone = before.filter(r => !keep.has(r.id));
    if (gone.length) {
        await db().from('grocery_receipts').delete().in('id', gone.map(r => r.id));
        const paths = gone.map(r => r.path).filter((p): p is string => Boolean(p));
        if (paths.length) await db().storage.from(BUCKET).remove(paths);
    }
    let firstPhoto: string | null = null;
    for (const [position, r] of input.receipts.entries()) {
        const existing = r.id ? before.find(b => b.id === r.id) : undefined;
        const rec = { refund_id: refund.id, position, shop: r.shop.trim() || null, amount: round2(r.amount) };
        const saved = existing
            ? await db().from('grocery_receipts').update(rec).eq('id', existing.id).select('id, receipt_path').single()
            : await db().from('grocery_receipts').insert(rec).select('id, receipt_path').single();
        if (saved.error) throw new Error(/grocery_receipts/.test(saved.error.message) ? 'Lancez la migration 016 dans Supabase.' : saved.error.message);
        const { id, receipt_path } = saved.data as { id: string; receipt_path: string | null };
        let path = receipt_path;
        if (r.photo) {
            path = `${BUSINESS_ID}/${refund.id}/${id}.jpg`;
            const up = await db().storage.from(BUCKET).upload(path, r.photo, { contentType: 'image/jpeg', upsert: true });
            if (up.error) throw new Error(`Photo du ticket non enregistrée : ${up.error.message}`);
            await db().from('grocery_receipts').update({ receipt_path: path }).eq('id', id);
        }
        firstPhoto = firstPhoto || path;
    }
    // The refund's own photo field follows the first receipt (older screens read it)
    await db().from('grocery_refunds').update({ receipt_path: firstPhoto }).eq('id', refund.id);
    return (await getRefund(refund.id))!;
}

/** The photos of all its receipts, in order (for the PDF). */
export async function getReceiptPhotos(refund: Refund): Promise<{ shop: string; amount: number; jpeg: Buffer }[]> {
    const out = [];
    for (const r of refund.receipts) {
        if (!r.path) continue;
        const { data, error } = await db().storage.from(BUCKET).download(r.path);
        if (!error && data) out.push({ shop: r.shop, amount: r.amount, jpeg: Buffer.from(await data.arrayBuffer()) });
    }
    return out;
}

/** One receipt photo (to show it again while editing). */
export async function getReceiptPhoto(refund: Refund, receiptId: string): Promise<Buffer | null> {
    const r = refund.receipts.find(x => x.id === receiptId);
    if (!r?.path) return null;
    const { data, error } = await db().storage.from(BUCKET).download(r.path);
    return error || !data ? null : Buffer.from(await data.arrayBuffer());
}

export async function setRefundStatus(id: string, status: RefundStatus): Promise<void> {
    const now = new Date().toISOString();
    const patch: Record<string, string | null> = { status, updated_at: now };
    if (status === 'sent') patch.sent_at = now;
    if (status === 'paid') patch.paid_at = now;
    if (status === 'draft') { patch.sent_at = null; patch.paid_at = null; }
    const { error } = await db().from('grocery_refunds').update(patch).eq('id', id);
    if (error) throw new Error(explain(error.message));
}

export async function deleteRefund(refund: Refund): Promise<void> {
    const paths = [...new Set([refund.receiptPath, ...refund.receipts.map(r => r.path)].filter((p): p is string => Boolean(p)))];
    if (paths.length) await db().storage.from(BUCKET).remove(paths);
    const { error } = await db().from('grocery_refunds').delete().eq('id', refund.id);
    if (error) throw new Error(explain(error.message));
}

/** The PDF was opened or downloaded (shown in the planning). Never blocks the PDF itself. */
export async function markPdfDownloaded(id: string): Promise<void> {
    await db().from('grocery_refunds').update({ pdf_downloaded_at: new Date().toISOString() }).eq('id', id).then(() => undefined, () => undefined);
}

/** For the planning: the refund of each session, if any (Elisa only; nothing if migration 014 isn't run). */
export interface SessionRefund { id: string; total: number; hasReceipt: boolean; status: RefundStatus; pdfDownloadedAt: string | null }
export async function refundsForSessions(sessionIds: string[]): Promise<Record<string, SessionRefund>> {
    if (!sessionIds.length) return {};
    const { data, error } = await db().from('grocery_refunds').select('*').in('session_id', sessionIds);
    if (error || !data) return {};
    const live = !isTestEnvironment();
    return Object.fromEntries((data as DbRefund[]).map(toRefund).filter(r => r.sessionId && !(live && r.isTest)).map(r => [r.sessionId!, {
        id: r.id, total: r.total, hasReceipt: r.hasReceipt, status: r.status, pdfDownloadedAt: r.pdfDownloadedAt
    }]));
}

/** Refunds sent but not paid back after `days` days (to remind the client). */
export async function listUnpaidRefunds(days: number): Promise<Refund[]> {
    const before = new Date(Date.now() - days * 86400000).toISOString();
    // Not paid yet (the chef sends the PDF herself, so « ready » and « sent » both wait for the transfer)
    const { data, error } = await db().from('grocery_refunds').select('*').in('status', ['draft', 'sent']).lte('created_at', before).order('created_at').limit(10);
    if (error || !data) return [];
    const live = !isTestEnvironment();
    return (data as DbRefund[]).map(toRefund).filter(r => !(live && r.isTest));
}
