import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { getReceiptPhoto } from '@/lib/db/refunds';
import { refundForStaff } from '@/lib/refunds/access';

/** GET → one receipt's photo (to see it again while editing). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; rid: string }> }) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    const { id, rid } = await params;
    const found = await refundForStaff(staff, id);
    const jpeg = found ? await getReceiptPhoto(found.refund, rid) : null;
    if (!jpeg) return NextResponse.json({ error: 'Photo introuvable' }, { status: 404 });
    return new NextResponse(new Uint8Array(jpeg), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' } });
}
