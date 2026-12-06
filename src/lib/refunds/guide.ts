import type { Refund, RefundSettings } from '../db/refunds';
import { getSession } from '../db/sessions';
import { getMenu } from '../db/menus';
import { addDaysIso } from '../db/series';
import { getWeekStartForDate } from '../dateUtils';
import { dishesOfSession } from '../sessionDishes';
import { getClosing, getGuideWeek, guideDishes, type GuideDish } from './reheat';
import { buildGuidePdf, frDate, guideFileName } from './pdf';

/**
 * The reheating guide, two ways: the week's (every dish of that week's menu, to prepare it) and a
 * client's (only the dishes cooked at their session, sent with the groceries refund).
 */

export async function weekGuide(weekStart: string) {
    const [menu, week, closing] = await Promise.all([getMenu(weekStart), getGuideWeek(weekStart), getClosing()]);
    return {
        weekStart, weekLabel: menu.weekLabel,
        prevWeek: addDaysIso(weekStart, -7), nextWeek: addDaysIso(weekStart, 7),
        week, closing, dishes: await guideDishes(menu.recipes)
    };
}

export async function buildWeekGuide(weekStart: string, settings: RefundSettings): Promise<{ pdf: Uint8Array; name: string }> {
    const g = await weekGuide(weekStart);
    const pdf = await buildGuidePdf({ settings, subtitle: `Tous les plats du menu · ${g.weekLabel}`, detail: g.weekLabel, week: g.week, closing: g.closing, dishes: g.dishes });
    return { pdf, name: guideFileName('semaine', weekStart) };
}

/** The dishes of the refund's session, each with how to keep and reheat it. */
export async function sessionGuideDishes(refund: Refund): Promise<GuideDish[]> {
    const session = refund.sessionId ? await getSession(refund.sessionId) : null;
    if (!session) return [];
    return guideDishes(await dishesOfSession(session));
}

export async function buildSessionGuide(refund: Refund, settings: RefundSettings): Promise<{ pdf: Uint8Array; name: string }> {
    const weekStart = getWeekStartForDate(refund.sessionDate);
    const [dishes, week, closing] = await Promise.all([sessionGuideDishes(refund), getGuideWeek(weekStart), getClosing()]);
    const pdf = await buildGuidePdf({
        settings, week, closing, dishes,
        subtitle: `Les plats de ${refund.clientName}`,
        detail: `Séance du ${frDate(refund.sessionDate)}`
    });
    return { pdf, name: guideFileName(refund.clientName, refund.sessionDate) };
}
