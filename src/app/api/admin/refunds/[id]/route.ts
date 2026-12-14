import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { deleteRefund, setRefundStatus } from '@/lib/db/refunds';
import { refundForStaff } from '@/lib/refunds/access';

/**
 * One grocery refund (the owner, or the chef who cooked the session). The app makes the PDF; the chef sends it.
 * GET → the refund
 * PATCH { status: 'draft' | 'paid' } → « Payé » when the transfer arrives (or back to waiting)
 * DELETE → removes it (and the receipt photos)
 */
type Params = { params: Promise<{ id: string }> };
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });
const notFound = () => err(new Error('Remboursement introuvable'), 404);

export async function GET(_req: NextRequest, { params }: Params) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    const found = await refundForStaff(staff, (await params).id);
    return found ? NextResponse.json({ refund: found.refund }) : notFound();
}

export async function PATCH(req: NextRequest, { params }: Params) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const found = await refundForStaff(staff, (await params).id);
        if (!found) return notFound();
        const { status } = await req.json();
        if (!['draft', 'sent', 'paid'].includes(status)) return err(new Error('Statut invalide'));
        await setRefundStatus(found.refund.id, status);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const found = await refundForStaff(staff, (await params).id);
        if (!found) return notFound();
        await deleteRefund(found.refund);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
