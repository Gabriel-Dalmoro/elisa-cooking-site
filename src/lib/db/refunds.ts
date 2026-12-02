import { getSupabaseAdmin } from '../supabase/admin';
import { isTestEnvironment } from '../testMode';
import { listSessions } from './sessions';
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
    status: RefundStatus;
    sentAt: string | null;
    paidAt: string | null;
    pdfDownloadedAt: string | null;
    isTest: boolean;
    createdAt: string;
}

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
}

const num = (v: string | number | null) => (v === null || v === undefined ? null : Number(v));
const BUCKET = 'receipts';
const db = () => getSupabaseAdmin();

function toRefund(r: DbRefund): Refund {
    return {
        id: r.id, sessionId: r.session_id, clientId: r.client_id, clientName: r.client_name, clientEmail: r.client_email || '',
        sessionDate: r.session_date, shop: r.shop || '', groceriesAmount: Number(r.groceries_amount),
        pastryAmount: num(r.pastry_amount), travelAmount: num(r.travel_amount), total: Number(r.total),
        reference: r.reference, hasReceipt: Boolean(r.receipt_path), receiptPath: r.receipt_path,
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

/** Can a document be sent? (bank details are the one thing it can't go without) */
export function missingSettings(s: RefundSettings): string[] {
    const missing: string[] = [];
    if (!s.legalName) missing.push('le nom du titulaire du compte');
    if (!s.iban) missing.push('l’IBAN');
    return missing;
}

// ---------------------------------------------------------------- refunds

/** Sessions of the last `days` days up to today, newest first, each with its refund. */
export async function listRefundRows(todayIso: string, days = 45): Promise<{ rows: RefundRow[]; others: Refund[] }> {
    const from = new Date(Date.parse(`${todayIso}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
    const [sessions, clients, refundsRes] = await Promise.all([
        listSessions(from, todayIso),
        listClients(),
        db().from('grocery_refunds').select('*').gte('session_date', from).order('session_date', { ascending: false })
    ]);
    if (refundsRes.error) throw new Error(explain(refundsRes.error.message));
    const live = !isTestEnvironment();
    const refunds = (refundsRes.data as DbRefund[]).map(toRefund).filter(r => !(live && r.isTest));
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
    return { rows, others };
}

export async function getRefund(id: string): Promise<Refund | null> {
    const { data, error } = await db().from('grocery_refunds').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(explain(error.message));
    return data ? toRefund(data as DbRefund) : null;
}

/** « COURSES-SIMPSON-0112 »: what the client writes on the transfer, so Elisa recognises it. */
export function refundReference(clientName: string, dateIso: string): string {
    const last = clientName.trim().split(/\s+/).pop() || 'CLIENT';
    const word = last.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 12) || 'CLIENT';
    return `COURSES-${word}-${dateIso.slice(8, 10)}${dateIso.slice(5, 7)}`;
}

export interface RefundInput {
    sessionId: string;
    clientId: string;
    clientName: string;
    clientEmail: string;
    sessionDate: string;
    shop: string;
    groceriesAmount: number;
    pastryAmount: number | null;
    travelAmount: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Creates or updates the refund of a session. A refund already sent keeps its status. */
export async function saveRefund(input: RefundInput): Promise<Refund> {
    const total = round2(input.groceriesAmount + (input.pastryAmount || 0) + (input.travelAmount || 0));
    const row = {
        session_id: input.sessionId,
        client_id: input.clientId || null,
        client_name: input.clientName,
        client_email: input.clientEmail || null,
        session_date: input.sessionDate,
        shop: input.shop || null,
        groceries_amount: round2(input.groceriesAmount),
        pastry_amount: input.pastryAmount === null ? null : round2(input.pastryAmount),
        travel_amount: input.travelAmount === null ? null : round2(input.travelAmount),
        total,
        reference: refundReference(input.clientName, input.sessionDate),
        is_test: isTestEnvironment(),
        updated_at: new Date().toISOString()
    };
    const { data, error } = await db().from('grocery_refunds')
        .upsert(row, { onConflict: 'session_id' }).select('*').single();
    if (error) throw new Error(explain(error.message));
    return toRefund(data as DbRefund);
}

/** Stores the receipt photo (JPEG) and links it to the refund. */
export async function saveReceipt(refundId: string, jpeg: Buffer): Promise<void> {
    const path = `${BUSINESS_ID}/${refundId}.jpg`;
    const { error } = await db().storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(`Photo du ticket non enregistrée : ${error.message}. Migration 014 lancée ?`);
    const { error: e2 } = await db().from('grocery_refunds').update({ receipt_path: path }).eq('id', refundId);
    if (e2) throw new Error(explain(e2.message));
}

export async function getReceipt(refund: Refund): Promise<Buffer | null> {
    if (!refund.receiptPath) return null;
    const { data, error } = await db().storage.from(BUCKET).download(refund.receiptPath);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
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
    if (refund.receiptPath) await db().storage.from(BUCKET).remove([refund.receiptPath]);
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
