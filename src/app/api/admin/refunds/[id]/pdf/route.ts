import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { getReceiptPhotos, markPdfDownloaded, settingsForCook } from '@/lib/db/refunds';
import { refundForStaff } from '@/lib/refunds/access';
import { buildRefundPdf, refundFileName } from '@/lib/refunds/pdf';

/**
 * GET → the refund as a PDF (letter + one page per receipt), with the details of the chef who
 * cooked the session (their bank), under the business's brand. ?download=1 to save it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const found = await refundForStaff(staff, (await params).id);
        if (!found) return NextResponse.json({ error: 'Remboursement introuvable' }, { status: 404 });
        const { refund, session } = found;
        const [{ settings }, photos] = await Promise.all([settingsForCook(session?.assignedTo ?? null), getReceiptPhotos(refund)]);
        const pdf = await buildRefundPdf(refund, settings, photos);
        await markPdfDownloaded(refund.id);
        return new NextResponse(Buffer.from(pdf), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `${req.nextUrl.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${refundFileName(refund)}"`,
                'Cache-Control': 'no-store'
            }
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
