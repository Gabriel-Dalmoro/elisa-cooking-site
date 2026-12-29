import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { canAccessSession, isOwner } from '@/lib/access';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { todayParis } from '@/lib/db/booking';
import { getSession } from '@/lib/db/sessions';
import { approveWeek, weekGuide } from '@/lib/refunds/guide';
import { saveClosing, saveDishCard, saveGuideWeek } from '@/lib/refunds/reheat';

/**
 * The reheating guide's content (used by « Après la séance »).
 * GET ?week=YYYY-MM-DD → that week's « Conseil de la Cheffe » and every dish of its menu (the team)
 * PUT { approveWeek: YYYY-MM-DD, sessionId? } (the team): every dish still to check is fine as proposed
 * PUT { dish: { name, card } } (the team) · { weekStart, week: { greeting, tips } } · { closing } (owner)
 */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET(req: NextRequest) {
    const { denied } = await requireStaff();
    if (denied) return denied;
    try {
        const asked = req.nextUrl.searchParams.get('week');
        const weekStart = getWeekStartForDate(asked && ISO.test(asked) ? asked : todayParis());
        return NextResponse.json(await weekGuide(weekStart));
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (typeof body.approveWeek === 'string' && ISO.test(body.approveWeek)) {
            const session = typeof body.sessionId === 'string' ? await getSession(body.sessionId) : null;
            if (body.sessionId && (!session || !canAccessSession(staff, session))) return err(new Error('Séance introuvable'), 404);
            return NextResponse.json({ success: true, approved: await approveWeek(getWeekStartForDate(body.approveWeek), session || undefined) });
        }
        // A dish's card: anyone in the team who cooks it. The week's tip and the closing words: the owner.
        if (body.dish && typeof body.dish.name === 'string') await saveDishCard(body.dish.name, body.dish.card || {});
        else if (!isOwner(staff)) return err(new Error('Réservé à la responsable'), 403);
        else if (body.week && typeof body.weekStart === 'string' && ISO.test(body.weekStart)) await saveGuideWeek(getWeekStartForDate(body.weekStart), body.week);
        else if (typeof body.closing === 'string') await saveClosing(body.closing);
        else return err(new Error('Données invalides'));
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
