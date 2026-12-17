import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { todayParis } from '@/lib/db/booking';
import { getRefundSettings } from '@/lib/db/refunds';
import { buildWeekGuide } from '@/lib/refunds/guide';

/** GET ?week=YYYY-MM-DD → the week's guide as a PDF (every dish of the menu). ?download=1 to save it. */
export async function GET(req: NextRequest) {
    const { denied } = await requireStaff();
    if (denied) return denied;
    try {
        const asked = req.nextUrl.searchParams.get('week');
        const weekStart = getWeekStartForDate(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : todayParis());
        const { pdf, name } = await buildWeekGuide(weekStart, await getRefundSettings());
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
