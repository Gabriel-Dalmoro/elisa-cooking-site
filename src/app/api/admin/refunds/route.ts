import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getSession } from '@/lib/db/sessions';
import { getClientById } from '@/lib/db/clients';
import { getRefundSettings, listRefundRows, missingSettings, saveRefund, saveRefundSettings, type ReceiptInput } from '@/lib/db/refunds';
import { todayParis } from '@/lib/db/booking';
import { isTestEnvironment } from '@/lib/testMode';

/**
 * Grocery refunds (Elisa only).
 * GET → sessions of the last weeks with their refund, the document's details (bank…)
 * PUT { settings } → saves the details shown on the document
 * POST { sessionId, receipts: [{ id?, shop, amount, photo? }], pastryAmount, travelAmount }
 *   → saves the refund and its receipts (photo: a JPEG data URL, already made small by the browser;
 *     an existing receipt without a new photo keeps its own)
 */
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET() {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const today = todayParis();
        const [settings, list] = await Promise.all([getRefundSettings(), listRefundRows(today)]);
        return NextResponse.json({ today, testMode: isTestEnvironment(), settings, missing: missingSettings(settings), ...list });
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (body.settings) await saveRefundSettings(body.settings);
        const settings = await getRefundSettings();
        return NextResponse.json({ success: true, settings, missing: missingSettings(settings) });
    } catch (e) {
        return err(e);
    }
}

const amount = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n >= 0 && n < 100000 ? n : NaN;
};

const JPEG = 'data:image/jpeg;base64,';

export async function POST(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        const session = typeof body.sessionId === 'string' ? await getSession(body.sessionId) : null;
        if (!session) return err(new Error('Séance introuvable'), 404);
        const pastry = amount(body.pastryAmount);
        const travel = amount(body.travelAmount);
        if (Number.isNaN(pastry) || Number.isNaN(travel)) return err(new Error('Montant invalide'));

        const raw = Array.isArray(body.receipts) ? body.receipts.slice(0, 12) : [];
        if (!raw.length) return err(new Error('Ajoutez au moins un ticket.'));
        const receipts: ReceiptInput[] = [];
        for (const [i, r] of raw.entries()) {
            const a = amount(r?.amount);
            if (a === null || Number.isNaN(a)) return err(new Error(`Montant du ticket ${i + 1} invalide`));
            let photo: Buffer | undefined;
            if (typeof r.photo === 'string' && r.photo.startsWith(JPEG)) {
                photo = Buffer.from(r.photo.slice(JPEG.length), 'base64');
                if (photo.length > 4_000_000) return err(new Error(`Photo du ticket ${i + 1} trop lourde`));
            }
            receipts.push({ id: typeof r.id === 'string' && !r.id.startsWith('legacy-') && !r.id.startsWith('new-') ? r.id : undefined, shop: typeof r.shop === 'string' ? r.shop.slice(0, 80) : '', amount: a, photo });
        }
        const client = session.clientId ? await getClientById(session.clientId) : null;

        const refund = await saveRefund({
            sessionId: session.id,
            clientId: session.clientId,
            clientName: client?.name || session.clientName,
            recipients: client?.email ? [client.email] : [], // shown on the PDF as the client's contact
            sessionDate: session.dateIso,
            receipts,
            pastryAmount: pastry,
            travelAmount: travel
        });
        return NextResponse.json({ success: true, id: refund.id });
    } catch (e) {
        return err(e);
    }
}
