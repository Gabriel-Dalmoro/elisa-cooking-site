import type { BookingSession, WeeklyDish } from './types/cooking-ops';
import { getClientById } from './db/clients';
import { getMenu } from './db/menus';
import { getSelection } from './db/selections';
import { getWeekStartForDate } from './dateUtils';
import { alignSelectionToMenu } from './chosenDishes';
import { chosenVersion } from './diets';

/**
 * The dishes cooked at one session: what the client chose (in the version for their diet),
 * their own dish if they wrote one, and the dishes offered for this session only.
 * Same list as the kitchen sheet.
 */
export async function dishesOfSession(session: BookingSession): Promise<WeeklyDish[]> {
    const weekStart = getWeekStartForDate(session.dateIso);
    const [client, menu] = await Promise.all([
        session.clientId ? getClientById(session.clientId) : Promise.resolve(null),
        getMenu(weekStart)
    ]);
    const selection = alignSelectionToMenu(client ? await getSelection(client.id, weekStart) : null, menu.recipes);
    const chosenIds = selection?.selectedDishIds || [];
    const dishes: WeeklyDish[] = menu.recipes
        .filter(d => chosenIds.includes(d.id))
        .map(d => {
            const v = chosenVersion(d, selection?.variantIds?.[d.id]);
            const title = selection?.titleOverrides?.[d.id];
            return title ? { ...v, name: title } : v;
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
