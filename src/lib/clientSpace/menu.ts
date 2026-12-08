import { updateClient } from '@/lib/db/clients';
import { findPastSeasonDish, getClientFacingMenu, listPastSeasonDishes } from '@/lib/db/menus';
import { getSelection, setRecipeOverride, upsertSelection, CUSTOM_DISH_RECIPE_ID } from '@/lib/db/selections';
import { sendSelectionEmail } from '@/lib/selectionEmail';
import { ClientProfile, WeeklyDish } from '@/lib/types/cooking-ops';
import { chosenVersion, menuForClient } from '@/lib/diets';
import { alignSelectionToMenu } from '@/lib/chosenDishes';
import { listSessions } from '@/lib/db/sessions';

/** Dishes to choose that week: what Elisa set for that week's session only, else the client's formula. */
async function dishCountForWeek(client: ClientProfile, weekStart: string): Promise<number> {
    const { startIso, endIso } = getWeekBoundsForStart(weekStart);
    const sessions = await listSessions(startIso, endIso).catch(() => []);
    const override = sessions.find(s => s.clientId === client.id && s.dishCountOverride)?.dishCountOverride;
    return override || client.defaultDishCount;
}
import { getStaffMember } from '@/lib/db/staff';
import { effectiveRecipe } from '@/lib/grocery/recipe';
import { getWeekBoundsForStart, getWeekOffsetForDate, isMondayIso, seasonOf, SEASON_OF_PHRASE, SEASON_PHRASE } from '@/lib/dateUtils';

/**
 * What a client sees and sends when choosing dishes, shared by the personal link (/choisir/[token],
 * /api/cooking-ops/client) and « Mon espace » (/espace, /api/espace). Only what the client needs
 * to pick dishes: never phone, address, access code, notes, or Elisa's recipe instructions.
 */
export async function toPublicClient(client: ClientProfile) {
    // Who the client deals with: their chef's first name, or Elisa
    let cook = 'Elisa';
    if (client.chefId) {
        const chef = await getStaffMember(client.chefId).catch(() => null);
        if (chef?.active && chef.displayName) cook = chef.displayName.split(/\s+/)[0];
    }
    return {
        firstName: client.name.split(/\s+/)[0],
        defaultDishCount: client.defaultDishCount,
        allergies: client.allergies,
        dislikes: client.dislikes || '',
        cook
    };
}

export function toPublicDish(dish: WeeklyDish, badge = '') {
    return {
        id: dish.id,
        name: dish.name,
        category: dish.category,
        description: dish.description || '',
        // How it keeps (Elisa's estimate), so a client cooking ahead chooses well
        freezable: typeof dish.freezable === 'boolean' ? dish.freezable : null,
        fridgeDays: dish.fridgeDays || null,
        ...(badge ? { badge } : {})
    };
}

// "Cette semaine" / "Semaine prochaine": shown next to the dates so the client can't mix up two open weeks
function relativeWeek(weekStart: string): string {
    const offset = getWeekOffsetForDate(weekStart);
    if (offset <= 0) return 'Cette semaine';
    if (offset === 1) return 'Semaine prochaine';
    return `Dans ${offset} semaines`;
}

export const NOT_FOUND = { error: 'Ce lien n’est pas valide. Contactez Elisa.' };
export const CLOSED = { error: 'Les choix pour cette semaine sont clôturés. Contactez Elisa.' };
export const ALREADY_SUBMITTED = { error: 'Vous avez déjà envoyé vos choix pour cette semaine. Pour toute modification, contactez Elisa.', alreadySubmitted: true };

export interface Answer { status: number; body: Record<string, unknown> }

/** The open weeks for this client, with what they already sent (GET of the link and of the space). */
export async function clientMenuPayload(client: ClientProfile): Promise<Answer> {
    {
        const facing = await getClientFacingMenu();
        if (facing.state !== 'open') {
            return { status: 200, body: {
                client: await toPublicClient(client),
                state: facing.state,
                weekLabel: facing.state === 'closed' ? facing.menu.weekLabel : null
            } };
        }

        // Every open week, with what the client already sent for it (if anything)
        const weeks = await Promise.all(facing.menus.map(async menu => {
            const [existing, past, dishCount] = await Promise.all([
                getSelection(client.id, menu.weekStart).then(s => alignSelectionToMenu(s, menu.recipes)),
                listPastSeasonDishes(menu.weekStart),
                dishCountForWeek(client, menu.weekStart)
            ]);
            // Earlier dishes of the season the client can ask for again (not the ones already on this menu)
            const onThisMenu = new Set(menu.recipes.map(d => d.name.trim().toLowerCase()));
            const pastDishes = past
                .filter(p => !onThisMenu.has(p.dish.name.trim().toLowerCase()))
                .map(p => ({
                    ...toPublicDish(p.dish),
                    weekStart: p.weekStart,
                    cookedWeek: getWeekBoundsForStart(p.weekStart).weekLabel
                }));
            const season = seasonOf(menu.weekStart);
            return {
                weekStart: menu.weekStart,
                weekLabel: menu.weekLabel,
                when: relativeWeek(menu.weekStart),
                dishCount, // how many dishes to choose that week
                // This client's own 8: dishes that don't suit their diet come in Elisa's adapted version
                dishes: menuForClient(menu.recipes, client.allergies).map(({ dish, badge }) => toPublicDish(dish, badge)),
                pastDishes,
                seasonPhrase: SEASON_PHRASE[season], // « cet automne »
                seasonOfPhrase: SEASON_OF_PHRASE[season], // « de l'automne »
                existingSelection: existing
                    ? {
                        selectedDishIds: existing.selectedDishIds,
                        // Names as shown to the client (snapshot kept if a dish was later removed from the menu)
                        selectedDishNames: existing.selectedDishIds.map((id, i) => {
                            const dish = menu.recipes.find(d => d.id === id);
                            return (dish && chosenVersion(dish, existing.variantIds?.[id]).name) || existing.selectedDishNames[i] || '';
                        }),
                        dishNotes: existing.dishNotes,
                        customDish: existing.customDish || '',
                        generalNote: existing.generalNote,
                        submittedAt: existing.submittedAt
                    }
                    : null
            };
        }));
        return { status: 200, body: { client: await toPublicClient(client), state: 'open', weeks } };
    }
}

/**
 * Saves a client's choices for one open week (exactly the formula, final once sent), adds any new
 * allergy, and e-mails the chef. `dryRun` (preview look-alike): every check, nothing saved or sent.
 */
export async function submitChoices(client: ClientProfile, body: Record<string, unknown>, baseUrl: string, dryRun = false): Promise<Answer> {
    {
        const { weekStart, selectedDishIds, dishNotes, customDish, pastDish, generalNote, updatedAllergies, updatedDislikes } = body as Record<string, any>;

        if (typeof weekStart !== 'string' || !Array.isArray(selectedDishIds)) {
            return { status: 400, body: { error: 'Données invalides' } };
        }

        // The week the client was choosing for must still be open
        const facing = await getClientFacingMenu();
        const menu = facing.state === 'open' ? facing.menus.find(m => m.weekStart === weekStart) : undefined;
        if (!menu) {
            return { status: 409, body: CLOSED };
        }

        // Choices are final once sent: changes go through Elisa
        const existing = await getSelection(client.id, weekStart);
        if (existing) {
            return { status: 409, body: ALREADY_SUBMITTED };
        }

        // Exactly the formula: either all dishes from the menu, or all but one plus ONE custom dish
        const menuIds = new Set(menu.recipes.map(d => d.id));
        const ids = Array.from(new Set(selectedDishIds.filter((d: unknown): d is string => typeof d === 'string' && menuIds.has(d))));
        // A dish from an earlier menu of the season: checked here, and its recipe comes with it
        const picked = pastDish && typeof pastDish === 'object'
            && typeof pastDish.weekStart === 'string' && isMondayIso(pastDish.weekStart)
            && typeof pastDish.dishId === 'string'
            ? await findPastSeasonDish(weekStart, pastDish.weekStart, pastDish.dishId)
            : null;
        const custom = picked
            ? picked.name.slice(0, 500)
            : typeof customDish === 'string' ? customDish.trim().slice(0, 500) : '';
        const targetCount = Math.min(await dishCountForWeek(client, weekStart), menu.recipes.length);
        const expectedFromMenu = custom ? targetCount - 1 : targetCount;
        if (ids.length !== expectedFromMenu || ids.length + (custom ? 1 : 0) === 0) {
            return { status: 400, body: {
                error: custom
                    ? `Avec un plat sur mesure, choisissez ${expectedFromMenu} plat(s) du menu.`
                    : `Choisissez ${targetCount} plats (ou ${targetCount - 1} + un plat sur mesure).`
            } };
        }

        const cleanNotes: Record<string, string> = {};
        if (dishNotes && typeof dishNotes === 'object') {
            for (const id of ids) {
                const note = (dishNotes as Record<string, unknown>)[id];
                if (typeof note === 'string' && note.trim()) cleanNotes[id] = note.trim().slice(0, 500);
            }
        }

        // Allergies can only be ADDED from the client link, never removed (health safety).
        // Removing an allergy has to go through Elisa.
        const requestedAllergies: string[] = Array.isArray(updatedAllergies)
            ? updatedAllergies.filter((a: unknown): a is string => typeof a === 'string' && a.trim().length > 0).map((a: string) => a.trim().slice(0, 100))
            : [];
        const addedAllergies = requestedAllergies.filter(a => !client.allergies.includes(a));
        const allergies = [...client.allergies, ...addedAllergies];

        const dislikesChanged = typeof updatedDislikes === 'string' && updatedDislikes.trim() !== (client.dislikes || '').trim();
        if (dryRun) return { status: 200, body: { success: true, preview: true, message: 'Aperçu : rien n’est enregistré.' } };
        if (addedAllergies.length > 0 || dislikesChanged) {
            await updateClient(client.id, {
                ...(addedAllergies.length > 0 ? { allergies } : {}),
                ...(dislikesChanged ? { dislikes: String(updatedDislikes).slice(0, 500) } : {})
            });
        }

        // The versions the client was shown (from their allergies before this submission)
        const shown = new Map(menuForClient(menu.recipes, client.allergies).map(v => [v.dish.id, v]));
        let selection = await upsertSelection({
            clientId: client.id,
            weekStart,
            selectedDishIds: ids,
            selectedDishNames: ids.map(id => shown.get(id)?.dish.name || ''),
            variantIds: Object.fromEntries(ids.map(id => [id, shown.get(id)?.variantId || ''])),
            dishNotes: cleanNotes,
            customDish: custom,
            customDishFrom: picked ? pastDish.weekStart : undefined,
            generalNote: typeof generalNote === 'string' ? generalNote.trim().slice(0, 2000) : '',
            allergiesAtSubmission: allergies,
            allergiesAdded: addedAllergies
        });

        // Picked from an earlier menu: Elisa's recipe for it is copied onto this client's custom dish,
        // so the kitchen sheet and the grocery list are ready without retyping anything
        if (picked) {
            // Same split as the « Séparer » button: older recipes keep their ingredients inside the text
            const split = effectiveRecipe(picked.ingredients || '', (picked.instructions || []).join('\n'));
            const steps = split.steps.trim();
            const ingredients = split.ingredients.trim();
            if (steps || ingredients) {
                try {
                    selection = await setRecipeOverride(client.id, weekStart, CUSTOM_DISH_RECIPE_ID, steps, ingredients);
                } catch (e) {
                    // The choice is saved; only the recipe copy failed (Elisa can still add it by hand)
                    console.error('Copying the past recipe failed:', e);
                }
            }
        }

        // Tell Elisa (never blocks or fails the client's submission)
        await sendSelectionEmail({
            client: { ...client, allergies, ...(dislikesChanged ? { dislikes: String(updatedDislikes).slice(0, 500) } : {}) },
            selection,
            menu,
            baseUrl
        });

        return { status: 200, body: { success: true, message: 'Vos choix ont été enregistrés avec succès !' } };
    }
}

/** « Mon espace »: the open menus, with the client's ♥ / « pas pour moi » on each dish. */
export async function clientMenuWithRatings(client: ClientProfile): Promise<Answer> {
    const { listRatings } = await import('./dishes');
    const { dishKey } = await import('@/lib/refunds/reheat');
    const [a, ratings] = await Promise.all([clientMenuPayload(client), listRatings(client.id)]);
    type Dish = { name: string; rating?: string };
    for (const w of ((a.body.weeks as { dishes: Dish[]; pastDishes: Dish[] }[] | undefined) || [])) {
        for (const d of [...w.dishes, ...w.pastDishes]) {
            const r = ratings.get(dishKey(d.name));
            if (r) d.rating = r;
        }
    }
    return a;
}
