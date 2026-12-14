import type { Refund, RefundSettings } from '../db/refunds';
import { getSession } from '../db/sessions';
import { getMenu } from '../db/menus';
import { addDaysIso } from '../db/series';
import { getWeekStartForDate } from '../dateUtils';
import { dishesOfSession } from '../sessionDishes';
import { getClosing, getGuideWeek, guideDishes, type GuideDish, type GuideInput } from './reheat';
import { chosenVersion, dietLabel } from '../diets';
import type { WeeklyDish } from '../types/cooking-ops';
import { buildGuidePdf, frDate, guideFileName } from './pdf';

/**
 * The reheating guide, two ways: the week's (every dish of that week's menu, to prepare it) and a
 * client's (only the dishes cooked at their session, sent with the groceries refund).
 */

/** The week's dishes, each followed by its diet versions (a version keeps the original's card until it has its own). */
export function withVersions(dishes: WeeklyDish[]): GuideInput[] {
    return dishes.flatMap(d => [
        d as GuideInput,
        ...(d.variants || []).filter(v => v.name?.trim()).map(v => ({
            ...chosenVersion(d, v.id),
            baseName: d.name,
            versionLabel: v.diets.map(dietLabel).join(' + ') || 'Version adaptée',
            replacement: v.kind === 'replacement'
        }))
    ]);
}

export async function weekGuide(weekStart: string) {
    const [menu, week, closing] = await Promise.all([getMenu(weekStart), getGuideWeek(weekStart), getClosing()]);
    return {
        weekStart, weekLabel: menu.weekLabel,
        prevWeek: addDaysIso(weekStart, -7), nextWeek: addDaysIso(weekStart, 7),
        week, closing, dishes: await guideDishes(withVersions(menu.recipes))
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
