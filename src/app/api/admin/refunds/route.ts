import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getSession } from '@/lib/db/sessions';
import { getClientById } from '@/lib/db/clients';
import { getRefundSettings, listRefundRows, missingSettings, saveReceipt, saveRefund, saveRefundSettings } from '@/lib/db/refunds';
import { todayParis } from '@/lib/db/booking';
import { isTestEnvironment } from '@/lib/testMode';
import { getMailAccount } from '@/lib/mail/outbox';
import { mailLive } from '@/lib/features';

/**
 * Grocery refunds (Elisa only).
 * GET → sessions of the last weeks with their refund, the document's details (bank…)
 * PUT { settings } → saves the details shown on the document
 * POST { sessionId, shop, groceriesAmount, pastryAmount, travelAmount, clientEmail, receipt? } → saves the refund
 *   (receipt: the photo as a JPEG data URL, already made small by the browser)
 */
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET() {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const today = todayParis();
        const [settings, list, account] = await Promise.all([getRefundSettings(), listRefundRows(today), getMailAccount().catch(() => null)]);
        return NextResponse.json({
            today, testMode: isTestEnvironment(), mailLive: mailLive(), sendConfigured: Boolean(account && !account.lastError), sendFrom: account?.email || null,
            settings, missing: missingSettings(settings), ...list
        });
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        await saveRefundSettings(body.settings || {});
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

export async function POST(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        const session = typeof body.sessionId === 'string' ? await getSession(body.sessionId) : null;
        if (!session) return err(new Error('Séance introuvable'), 404);
        const groceries = amount(body.groceriesAmount);
        const pastry = amount(body.pastryAmount);
        const travel = amount(body.travelAmount);
        if (groceries === null || Number.isNaN(groceries)) return err(new Error('Montant des courses invalide'));
        if (Number.isNaN(pastry) || Number.isNaN(travel)) return err(new Error('Montant invalide'));
        const client = session.clientId ? await getClientById(session.clientId) : null;
        const email = typeof body.clientEmail === 'string' ? body.clientEmail.trim().slice(0, 200) : client?.email || '';

        const refund = await saveRefund({
            sessionId: session.id,
            clientId: session.clientId,
            clientName: client?.name || session.clientName,
            clientEmail: email,
            sessionDate: session.dateIso,
            shop: typeof body.shop === 'string' ? body.shop.trim().slice(0, 80) : '',
            groceriesAmount: groceries,
            pastryAmount: pastry,
            travelAmount: travel
        });

        if (typeof body.receipt === 'string' && body.receipt.startsWith('data:image/jpeg;base64,')) {
            const jpeg = Buffer.from(body.receipt.slice('data:image/jpeg;base64,'.length), 'base64');
            if (jpeg.length > 4_000_000) return err(new Error('Photo trop lourde'));
            await saveReceipt(refund.id, jpeg);
        }
        return NextResponse.json({ success: true, id: refund.id });
    } catch (e) {
        return err(e);
    }
}
