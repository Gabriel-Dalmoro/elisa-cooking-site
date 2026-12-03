import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getReceiptPhoto, getRefund } from '@/lib/db/refunds';

/** GET → one receipt's photo (to see it again while editing). Elisa only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; rid: string }> }) {
    const denied = await requireOwner();
    if (denied) return denied;
    const { id, rid } = await params;
    const refund = await getRefund(id).catch(() => null);
    const jpeg = refund ? await getReceiptPhoto(refund, rid) : null;
    if (!jpeg) return NextResponse.json({ error: 'Photo introuvable' }, { status: 404 });
    return new NextResponse(new Uint8Array(jpeg), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' } });
}
