import { NextRequest, NextResponse } from 'next/server';
import { getCurrentStaff } from '@/lib/auth';
import { recordEvent, recordTime, recordView, shouldTrack } from '@/lib/usage';

/**
 * POST { id, path, device } → a page was opened · { id, seconds } → time spent on it
 *      { event: { kind, page, target, action, status, ms, message, device } } → an action, an error, a slow load
 * Live site only, never for excluded accounts (lib/usage.ts). Never fails the page.
 */
export async function POST(req: NextRequest) {
    try {
        const staff = await getCurrentStaff();
        if (!staff || !shouldTrack(staff)) return new NextResponse(null, { status: 204 });
        const body = JSON.parse(await req.text());
        if (body.event && typeof body.event === 'object') { await recordEvent(staff, body.event); return new NextResponse(null, { status: 204 }); }
        if (typeof body.id !== 'string') return new NextResponse(null, { status: 204 });
        if (typeof body.seconds === 'number') await recordTime(staff, body.id, body.seconds);
        else if (typeof body.path === 'string') await recordView(staff, body.id, body.path, String(body.device || ''));
    } catch { /* never block anything for statistics */ }
    return new NextResponse(null, { status: 204 });
}
