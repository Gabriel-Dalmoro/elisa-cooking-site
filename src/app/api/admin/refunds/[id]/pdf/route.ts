import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getReceipt, getRefund, getRefundSettings, markPdfDownloaded } from '@/lib/db/refunds';
import { buildRefundPdf, refundFileName } from '@/lib/refunds/pdf';

/** GET → the document as a PDF (opened in the browser; ?download=1 to save it). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return NextResponse.json({ error: 'Remboursement introuvable' }, { status: 404 });
        const pdf = await buildRefundPdf(refund, await getRefundSettings(), await getReceipt(refund));
        const name = refundFileName(refund);
        await markPdfDownloaded(refund.id);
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
