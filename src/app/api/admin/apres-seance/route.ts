import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { isOwner } from '@/lib/access';
import { getChefDetails, getRefundSettings, listRefundRows, missingSettings } from '@/lib/db/refunds';
import { todayParis } from '@/lib/db/booking';
import { guideStatus, weekGuide } from '@/lib/refunds/guide';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { isTestEnvironment } from '@/lib/testMode';
import { BUSINESS_OPTIONS } from '@/lib/businessOptions';

/**
 * « Après la séance »: the sessions of the last days (?days=7 by default, more on demand), each with
 * where it stands: dishes of the reheating guide still to check, and (when the business does the
 * groceries) its refund. The owner sees every session, a chef their own.
 * `missing`: what the signed-in person still has to fill in « Mes coordonnées » for their refunds.
 */
export async function GET(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const today = todayParis();
        const asked = Number(req.nextUrl.searchParams.get('days'));
        const days = Number.isFinite(asked) && asked >= 7 && asked <= 120 ? Math.round(asked) : 7;
        const owner = isOwner(staff);
        const groceries = BUSINESS_OPTIONS.groceries;

        const list = await listRefundRows(today, days);
        const mine = owner ? list.sessions : list.sessions.filter(s => s.assignedTo === staff.userId);
        const ids = new Set(mine.map(s => s.id));
        const [status, week, missing] = await Promise.all([
            guideStatus(mine),
            weekGuide(getWeekStartForDate(today)).catch(() => null),
            groceries
                ? (owner ? getRefundSettings().then(missingSettings) : getChefDetails(staff.userId).then(c => missingSettings(c?.details || {})))
                : Promise.resolve([] as string[])
        ]);
        const rows = list.rows.filter(r => ids.has(r.sessionId)).map(r => ({
            ...r,
            refund: groceries ? r.refund : null,
            dishes: status.get(r.sessionId)?.dishes ?? 0,
            toCheck: status.get(r.sessionId)?.toCheck ?? 0
        }));
        return NextResponse.json({
            today, days, owner, groceries, testMode: isTestEnvironment(), missing, rows,
            // This week's whole guide, for the card at the top: how many dishes, how many still to check
            guide: week ? { week: week.weekStart, label: week.weekLabel, dishes: week.dishes.length, toCheck: week.dishes.filter(d => d.source === 'template').length } : null,
            others: owner && groceries ? list.others : []
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
