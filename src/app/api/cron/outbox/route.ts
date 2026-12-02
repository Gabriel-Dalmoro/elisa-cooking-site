import { NextRequest, NextResponse } from 'next/server';
import { retryDue } from '@/lib/mail/outbox';

/**
 * Daily job (vercel.json): tries again the e-mails that failed. Vercel calls it with
 * « Authorization: Bearer $CRON_SECRET »; anyone else is turned away.
 */
export async function GET(req: NextRequest) {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
        return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
    }
    const sent = await retryDue();
    return NextResponse.json({ success: true, sent });
}
