import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { canAccessSession } from '@/lib/access';
import { getSession } from '@/lib/db/sessions';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { sessionGuideDishes } from '@/lib/refunds/guide';

/** GET → the session's dishes in the reheating guide (which still use a template), and its week. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const session = await getSession((await params).sessionId);
        if (!session || !canAccessSession(staff, session)) return NextResponse.json({ error: 'Séance introuvable' }, { status: 404 });
        const dishes = await sessionGuideDishes(session);
        return NextResponse.json({ weekStart: getWeekStartForDate(session.dateIso), dishes: dishes.map(d => ({ name: d.name, source: d.source })) });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
