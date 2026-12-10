import { NextRequest, NextResponse } from 'next/server';
import { loadMonthOverview } from '@/lib/cookingOps';
import { currentMonthKey, isMonthKey } from '@/lib/dateUtils';
import { requireStaff } from '@/lib/auth';
import { isOwner } from '@/lib/access';

/**
 * GET ?month=YYYY-MM[&sync=-1,0,1] → the sessions of that month's grid (Monday first).
 * Elisa sees everyone's; a chef only their own. `sync` lists week offsets of Elisa's
 * Google Calendar to re-read first (at most 6, ignored for a chef).
 */
export async function GET(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;

    try {
        const { searchParams } = new URL(req.url);
        const monthParam = searchParams.get('month');
        const month = isMonthKey(monthParam) ? monthParam : currentMonthKey();
        const owner = isOwner(staff);
        const sync = owner
            ? (searchParams.get('sync') || '').split(',').filter(Boolean).map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && Math.abs(n) <= 104).slice(0, 6)
            : [];
        return NextResponse.json(await loadMonthOverview(month, owner ? undefined : staff.userId, sync));
    } catch (error) {
        console.error('Error fetching month planning:', error);
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}
