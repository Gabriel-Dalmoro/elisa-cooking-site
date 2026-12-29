import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { canAccessSession, isOwner } from '@/lib/access';
import { getSession } from '@/lib/db/sessions';
import { getClientById } from '@/lib/db/clients';
import { getMenu } from '@/lib/db/menus';
import { getRefundForSession, missingSettings, settingsForCook } from '@/lib/db/refunds';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { getClosing, getGuideWeek } from '@/lib/refunds/reheat';
import { sessionGuideDishes } from '@/lib/refunds/guide';
import { BUSINESS_OPTIONS } from '@/lib/businessOptions';

/**
 * Everything one session's « Après la séance » page needs, in one call: the client, the dishes of
 * their reheating guide (with each card, to check or change), the week's « Conseil de la Cheffe »,
 * and the grocery refund with whose bank details go on it.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const session = await getSession((await params).sessionId);
        if (!session || !canAccessSession(staff, session)) return NextResponse.json({ error: 'Séance introuvable' }, { status: 404 });
        const groceries = BUSINESS_OPTIONS.groceries;
        const weekStart = getWeekStartForDate(session.dateIso);
        const [client, dishes, note, closing, menu, refund, cook] = await Promise.all([
            session.clientId ? getClientById(session.clientId).catch(() => null) : Promise.resolve(null),
            sessionGuideDishes(session),
            getGuideWeek(weekStart),
            getClosing(),
            getMenu(weekStart),
            groceries ? getRefundForSession(session.id) : Promise.resolve(null),
            groceries ? settingsForCook(session.assignedTo ?? null) : Promise.resolve(null)
        ]);
        const clientName = client?.name || session.clientName;
        return NextResponse.json({
            owner: isOwner(staff),
            groceries,
            session: { id: session.id, dateIso: session.dateIso, timeSlot: session.timeSlot, clientName, clientId: client?.id || '', travelFee: client?.travelFee ?? null },
            week: { start: weekStart, label: menu.weekLabel },
            dishes, note, closing,
            refund: refund ? { ...refund, sessionId: session.id } : null,
            // Whose bank details go on the refund: the chef who cooked (their own), else the business's
            bank: cook ? {
                missing: missingSettings(cook.settings),
                mine: cook.chef ? cook.chef.userId === staff.userId : isOwner(staff),
                name: cook.chef?.name || null
            } : null
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
