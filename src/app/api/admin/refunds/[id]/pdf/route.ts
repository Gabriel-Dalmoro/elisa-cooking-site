import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getReceiptPhotos, getRefund, getRefundSettings, markPdfDownloaded } from '@/lib/db/refunds';
import { buildRefundPdf, refundFileName } from '@/lib/refunds/pdf';
import { buildSessionGuide } from '@/lib/refunds/guide';

/**
 * GET → the refund as a PDF (letter + one page per receipt); ?doc=guide → the reheating guide.
 * Opened in the browser; ?download=1 to save it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return NextResponse.json({ error: 'Remboursement introuvable' }, { status: 404 });
        const settings = await getRefundSettings();
        let pdf: Uint8Array, name: string;
        if (req.nextUrl.searchParams.get('doc') === 'guide') {
            ({ pdf, name } = await buildSessionGuide(refund, settings));
        } else {
            pdf = await buildRefundPdf(refund, settings, await getReceiptPhotos(refund));
            name = refundFileName(refund);
            await markPdfDownloaded(refund.id);
        }
        return new NextResponse(Buffer.from(pdf), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `${req.nextUrl.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${name}"`,
                'Cache-Control': 'no-store'
            }
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
