import type { BookingSession, ClientSelection, WeeklyDish, WeeklyMenuData } from './types/cooking-ops';
import { getClientById } from './db/clients';
import { getMenu } from './db/menus';
import { getSelection } from './db/selections';
import { getWeekStartForDate } from './dateUtils';
import { alignSelectionToMenu } from './chosenDishes';
import { chosenVersion, dietLabel } from './diets';

/**
 * The dishes cooked at one session: what the client chose (in the version for their diet),
 * their own dish if they wrote one, and the dishes offered for this session only.
 * Same list as the kitchen sheet.
 */
export async function dishesOfSession(
    session: BookingSession,
    known?: { menu: WeeklyMenuData; selection: ClientSelection | null } // already read (a list of sessions)
): Promise<(WeeklyDish & { baseName?: string; versionLabel?: string; replacement?: boolean })[]> {
    const weekStart = getWeekStartForDate(session.dateIso);
    let menu: WeeklyMenuData, raw: ClientSelection | null;
    if (known) ({ menu, selection: raw } = known);
    else {
        const [client, m] = await Promise.all([
            session.clientId ? getClientById(session.clientId) : Promise.resolve(null),
            getMenu(weekStart)
        ]);
        menu = m;
        raw = client ? await getSelection(client.id, weekStart) : null;
    }
    const selection = alignSelectionToMenu(raw, menu.recipes);
    const chosenIds = selection?.selectedDishIds || [];
    const dishes: (WeeklyDish & { baseName?: string; versionLabel?: string; replacement?: boolean })[] = menu.recipes
        .filter(d => chosenIds.includes(d.id))
        .map(d => {
            const variantId = selection?.variantIds?.[d.id];
            const v = chosenVersion(d, variantId);
            const title = selection?.titleOverrides?.[d.id];
            const variant = variantId ? (d.variants || []).find(x => x.id === variantId) : undefined;
            // A modified dish remembers its original, so the reheating guide can fall back on its card
            const modified = title || variant
                ? { baseName: d.name, versionLabel: variant ? variant.diets.map(dietLabel).join(' + ') : 'Renommé', replacement: variant?.kind === 'replacement' }
                : {};
            return { ...(title ? { ...v, name: title } : v), ...modified };
        });
    // A chosen dish since removed from the menu: still listed by name
    chosenIds.forEach((dishId, i) => {
        if (!menu.recipes.some(d => d.id === dishId) && selection?.selectedDishNames[i]) {
            dishes.push({ id: dishId, name: selection.selectedDishNames[i], category: '' });
        }
    });
    if (selection?.customDish) dishes.push({ id: '__custom__', name: selection.customDish, category: '' });
    for (const extra of session.extraDishes || []) {
        const fromMenu = extra.fromMenuDishId ? menu.recipes.find(d => d.id === extra.fromMenuDishId) : undefined;
        dishes.push({ ...(fromMenu || {}), id: extra.id, name: extra.name, category: fromMenu?.category || '' } as WeeklyDish);
    }
    return dishes;
}
