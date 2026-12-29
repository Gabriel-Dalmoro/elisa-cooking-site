import type { RefundSettings } from '../db/refunds';
import { getMenu } from '../db/menus';
import { getSelectionsForWeek } from '../db/selections';
import { addDaysIso } from '../db/series';
import { getWeekStartForDate } from '../dateUtils';
import { dishesOfSession } from '../sessionDishes';
import { dishCards, dishKey, getClosing, getGuideWeek, guideDishes, saveDishCard, type GuideDish, type GuideInput } from './reheat';
import { chosenVersion, dietLabel } from '../diets';
import type { BookingSession, WeeklyDish } from '../types/cooking-ops';
import { buildGuidePdf, frDate, guideFileName } from './pdf';

/**
 * The reheating guide a client gets after a session: only the dishes cooked for them, each with how
 * to keep and reheat it, and the week's « Conseil de la Cheffe ».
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

/** The week's dishes, all of them (the central guide page, and the to-do card). */
export async function weekGuide(weekStart: string) {
    const [menu, week, closing] = await Promise.all([getMenu(weekStart), getGuideWeek(weekStart), getClosing()]);
    return {
        weekStart, weekLabel: menu.weekLabel,
        prevWeek: addDaysIso(weekStart, -7), nextWeek: addDaysIso(weekStart, 7),
        week, closing, dishes: await guideDishes(withVersions(menu.recipes))
    };
}

/**
 * « Tout valider »: every dish of the week's menu (and of one session, whose dishes may be off the menu)
 * still on the template gets it as its own card. Cards already written are never touched. Originals
 * first: their diet versions then follow them, instead of getting a separate copy.
 */
export async function approveWeek(weekStart: string, session?: BookingSession): Promise<number> {
    const toCheck = async () => {
        const [week, own] = await Promise.all([weekGuide(weekStart), session ? sessionGuideDishes(session) : Promise.resolve([])]);
        const byKey = new Map([...week.dishes, ...own].filter(d => d.source === 'template').map(d => [dishKey(d.name), d]));
        return [...byKey.values()];
    };
    const originals = (await toCheck()).filter(d => !d.versionOf);
    await Promise.all(originals.map(d => saveDishCard(d.name, d)));
    const versions = await toCheck();
    await Promise.all(versions.map(d => saveDishCard(d.name, d)));
    return originals.length + versions.length;
}

/** The whole week's guide as a PDF (every dish of the menu): to read it through before the sessions. */
export async function buildWeekGuide(weekStart: string, settings: RefundSettings): Promise<{ pdf: Uint8Array; name: string }> {
    const g = await weekGuide(weekStart);
    const pdf = await buildGuidePdf({ settings, subtitle: `Tous les plats du menu · ${g.weekLabel}`, detail: g.weekLabel, week: g.week, closing: g.closing, dishes: g.dishes });
    return { pdf, name: guideFileName('semaine', weekStart) };
}

/** The dishes cooked at a session, each with how to keep and reheat it. */
export async function sessionGuideDishes(session: BookingSession): Promise<GuideDish[]> {
    return guideDishes(await dishesOfSession(session));
}

/**
 * For a list of sessions: how many dishes each has, and how many are still on the template (to check).
 * One read per week (menu, choices) and one for all the cards, however many sessions.
 */
export async function guideStatus(sessions: BookingSession[]): Promise<Map<string, { dishes: number; toCheck: number }>> {
    const weeks = [...new Set(sessions.map(s => getWeekStartForDate(s.dateIso)))];
    const byWeek = new Map(await Promise.all(weeks.map(async w => {
        const [menu, selections] = await Promise.all([getMenu(w), getSelectionsForWeek(w)]);
        return [w, { menu, selections }] as const;
    })));
    const lists = await Promise.all(sessions.map(async s => {
        const w = byWeek.get(getWeekStartForDate(s.dateIso))!;
        const selection = w.selections.find(x => x.clientId === s.clientId) || null;
        return [s.id, await dishesOfSession(s, { menu: w.menu, selection })] as const;
    }));
    const cards = await dishCards(lists.flatMap(([, ds]) => ds.flatMap(d => (d.baseName ? [d.name, d.baseName] : [d.name]))));
    const hasCard = (name?: string) => Boolean(name && cards.get(dishKey(name))?.methods.length);
    return new Map(lists.map(([id, ds]) => {
        const named = ds.filter(d => d.name);
        const toCheck = named.filter(d => !hasCard(d.name) && !(d.baseName && !d.replacement && hasCard(d.baseName))).length;
        return [id, { dishes: named.length, toCheck }];
    }));
}

/** The guide a client gets after a session: only their dishes, with the week's tip. */
export async function buildSessionGuide(session: BookingSession, clientName: string, settings: RefundSettings): Promise<{ pdf: Uint8Array; name: string }> {
    const weekStart = getWeekStartForDate(session.dateIso);
    const [dishes, week, closing] = await Promise.all([sessionGuideDishes(session), getGuideWeek(weekStart), getClosing()]);
    const pdf = await buildGuidePdf({
        settings, week, closing, dishes,
        subtitle: `Les plats de ${clientName}`,
        detail: `Séance du ${frDate(session.dateIso)}`
    });
    return { pdf, name: guideFileName(clientName, session.dateIso) };
}
