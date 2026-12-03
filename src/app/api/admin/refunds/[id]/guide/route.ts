import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getRefund } from '@/lib/db/refunds';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { sessionGuideDishes } from '@/lib/refunds/guide';

/** GET → the dishes of the refund's session in the guide (and which still use a template), and its week. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return NextResponse.json({ error: 'Remboursement introuvable' }, { status: 404 });
        const dishes = await sessionGuideDishes(refund);
        return NextResponse.json({ weekStart: getWeekStartForDate(refund.sessionDate), dishes: dishes.map(d => ({ name: d.name, source: d.source })) });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
