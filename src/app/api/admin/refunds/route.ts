import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { canAccessSession, isOwner } from '@/lib/access';
import { getSession } from '@/lib/db/sessions';
import { getClientById, updateClient } from '@/lib/db/clients';
import { saveRefund, type ReceiptInput } from '@/lib/db/refunds';

/**
 * POST { sessionId, receipts: [{ id?, shop, amount, photo? }], pastryAmount, travelAmount, rememberTravel? }
 *   → saves the session's grocery refund and its receipts (the owner, or the chef who cooked it).
 *     rememberTravel: the owner keeps this travel fee on the client, for their next refunds.
 *     photo: a JPEG data URL, already made small by the browser; an existing receipt without a new
 *     photo keeps its own. (The details on the document: /api/admin/apres-seance/coordonnees.)
 */
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

const amount = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n >= 0 && n < 100000 ? n : NaN;
};

const JPEG = 'data:image/jpeg;base64,';

export async function POST(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        const session = typeof body.sessionId === 'string' ? await getSession(body.sessionId) : null;
        if (!session || !canAccessSession(staff, session)) return err(new Error('Séance introuvable'), 404);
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
        // The refund is saved whatever happens here
        let warning: string | undefined;
        if (body.rememberTravel === true && travel && client && isOwner(staff)) {
            await updateClient(client.id, { travelFee: travel }).catch(e => {
                warning = `Ticket enregistré, mais pas le montant habituel. ${e instanceof Error ? e.message : ''}`.trim();
            });
        }
        return NextResponse.json({ success: true, id: refund.id, warning });
    } catch (e) {
        return err(e);
    }
}
