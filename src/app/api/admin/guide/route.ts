import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getWeekStartForDate } from '@/lib/dateUtils';
import { todayParis } from '@/lib/db/booking';
import { weekGuide } from '@/lib/refunds/guide';
import { saveClosing, saveDishCard, saveGuideWeek } from '@/lib/refunds/reheat';

/**
 * The weekly reheating guide (Elisa only).
 * GET ?week=YYYY-MM-DD (default: this week) → the week's « Conseil de la Cheffe » and its menu's dishes,
 *     each with its card (or the template of its kind, to check)
 * PUT { weekStart, week: { greeting, tips } } · { dish: { name, card } } · { closing }
 */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET(req: NextRequest) {
    const denied = await requireOwner();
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
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (body.dish && typeof body.dish.name === 'string') await saveDishCard(body.dish.name, body.dish.card || {});
        else if (body.week && typeof body.weekStart === 'string' && ISO.test(body.weekStart)) await saveGuideWeek(getWeekStartForDate(body.weekStart), body.week);
        else if (typeof body.closing === 'string') await saveClosing(body.closing);
        else return err(new Error('Données invalides'));
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
