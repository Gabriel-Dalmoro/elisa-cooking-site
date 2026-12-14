import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { deleteRefund, getRefund, setRefundStatus } from '@/lib/db/refunds';

/**
 * One grocery refund (Elisa only). The app makes the PDF; she sends it herself.
 * GET → the refund
 * PATCH { status: 'draft' | 'paid' } → « Payé » when the transfer arrives (or back to waiting)
 * DELETE → removes it (and the receipt photos)
 */
type Params = { params: Promise<{ id: string }> };
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET(_req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    const refund = await getRefund((await params).id).catch(() => null);
    if (!refund) return err(new Error('Remboursement introuvable'), 404);
    return NextResponse.json({ refund });
}

export async function PATCH(req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        const { status } = await req.json();
        if (!['draft', 'sent', 'paid'].includes(status)) return err(new Error('Statut invalide'));
        await setRefundStatus(refund.id, status);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        await deleteRefund(refund);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
