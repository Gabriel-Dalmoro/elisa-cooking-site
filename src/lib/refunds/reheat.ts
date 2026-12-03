import { getSupabaseAdmin } from '../supabase/admin';
import { BUSINESS_ID } from '../db/booking';
import type { WeeklyDish } from '../types/cooking-ops';

/**
 * The reheating guide sent with the groceries refund. Written by itself from simple rules:
 * each dish gets the rule of its kind (meat, fish, vegetarian, vegan), unless Elisa wrote a note
 * for that dish — then the note is used, now and every time the dish comes back.
 * How long it keeps and whether it freezes come from the dish itself (recipe bank).
 */

export type ReheatKind = 'viande' | 'poisson' | 'vegetarien' | 'vegan' | 'autre';
export const KIND_LABEL: Record<ReheatKind, string> = { viande: 'Viande', poisson: 'Poisson', vegetarien: 'Végétarien', vegan: 'Végan', autre: 'Autres plats' };

export interface GuideSettings { intro: string; rules: Record<ReheatKind, string>; outro: string }

export const DEFAULT_GUIDE: GuideSettings = {
    intro: 'Vos plats sont prêts ! Voici comment les conserver et les réchauffer pour qu’ils restent aussi bons que le jour où ils ont été cuisinés.',
    rules: {
        viande: 'Au four à 160 °C, couvert d’un papier aluminium, 15 à 20 min, ou à la poêle à feu doux avec un filet d’eau. Au micro-ondes : 2 à 3 min en remuant à mi-chemin. Servez bien chaud à cœur.',
        poisson: 'Tout en douceur pour qu’il reste moelleux : au four à 150 °C, couvert, 10 à 15 min, ou au micro-ondes à puissance moyenne, 2 min environ. À ne réchauffer qu’une seule fois.',
        vegetarien: 'Au micro-ondes 2 à 3 min en remuant à mi-chemin, ou à la casserole à feu doux avec un peu d’eau. Gratins et tartes : au four à 180 °C, 10 à 15 min.',
        vegan: 'Au micro-ondes 2 à 3 min en remuant à mi-chemin, ou à la casserole à feu doux avec un peu d’eau ou de bouillon.',
        autre: 'Réchauffez jusqu’à ce que le plat soit bien chaud à cœur.'
    },
    outro: 'Plats congelés : laissez-les décongeler une nuit au réfrigérateur avant de les réchauffer.'
};

export function kindOf(category: string | undefined): ReheatKind {
    const c = (category || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (c.includes('viande')) return 'viande';
    if (c.includes('poisson')) return 'poisson';
    if (c.includes('vegan')) return 'vegan';
    if (c.includes('vegetarien')) return 'vegetarien';
    return 'autre';
}

export const dishKey = (name: string) => name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

const db = () => getSupabaseAdmin();

export async function getGuideSettings(): Promise<GuideSettings> {
    const { data } = await db().from('businesses').select('reheat_guide').eq('id', BUSINESS_ID).maybeSingle();
    const saved = (data as { reheat_guide?: Partial<GuideSettings> } | null)?.reheat_guide || {};
    return {
        intro: saved.intro ?? DEFAULT_GUIDE.intro,
        outro: saved.outro ?? DEFAULT_GUIDE.outro,
        rules: { ...DEFAULT_GUIDE.rules, ...(saved.rules || {}) }
    };
}

export async function saveGuideSettings(input: Partial<GuideSettings>): Promise<void> {
    const current = await getGuideSettings();
    const clean = (v: unknown, fallback: string) => (typeof v === 'string' ? v.trim().slice(0, 1500) : fallback);
    const rules = { ...current.rules };
    for (const k of Object.keys(DEFAULT_GUIDE.rules) as ReheatKind[]) rules[k] = clean(input.rules?.[k], rules[k]) || DEFAULT_GUIDE.rules[k];
    const next: GuideSettings = { intro: clean(input.intro, current.intro), outro: clean(input.outro, current.outro), rules };
    const { error } = await db().from('businesses').update({ reheat_guide: next }).eq('id', BUSINESS_ID);
    if (error) throw new Error(/reheat_guide/.test(error.message) ? 'Lancez la migration 016 dans Supabase.' : error.message);
}

export async function dishNotes(names: string[]): Promise<Map<string, string>> {
    const keys = [...new Set(names.map(dishKey))];
    if (!keys.length) return new Map();
    const { data, error } = await db().from('dish_reheat_notes').select('dish_key, note').eq('business_id', BUSINESS_ID).in('dish_key', keys);
    if (error || !data) return new Map();
    return new Map((data as { dish_key: string; note: string }[]).map(r => [r.dish_key, r.note]));
}

/** A note for one dish (empty = back to the rule of its kind). */
export async function saveDishNote(name: string, note: string): Promise<void> {
    const key = dishKey(name);
    if (!key) throw new Error('Plat sans nom');
    const text = note.trim().slice(0, 1500);
    const q = text
        ? db().from('dish_reheat_notes').upsert({ business_id: BUSINESS_ID, dish_key: key, dish_name: name.trim(), note: text, updated_at: new Date().toISOString() }, { onConflict: 'business_id,dish_key' })
        : db().from('dish_reheat_notes').delete().eq('business_id', BUSINESS_ID).eq('dish_key', key);
    const { error } = await q;
    if (error) throw new Error(/dish_reheat_notes/.test(error.message) ? 'Lancez la migration 016 dans Supabase.' : error.message);
}

export interface GuideDish {
    name: string;
    kind: ReheatKind;
    fridgeDays: number | null;
    freezable: boolean | null;
    text: string;
    fromNote: boolean; // Elisa's note for this dish, not the rule of its kind
}

/** The guide's dishes: each with how it keeps and how to reheat it. */
export async function guideDishes(dishes: WeeklyDish[], settings?: GuideSettings): Promise<GuideDish[]> {
    const s = settings || await getGuideSettings();
    const notes = await dishNotes(dishes.map(d => d.name));
    return dishes.filter(d => d.name).map(d => {
        const kind = kindOf(d.category);
        const note = notes.get(dishKey(d.name));
        return {
            name: d.name, kind, fridgeDays: d.fridgeDays ?? null, freezable: d.freezable ?? null,
            text: note || s.rules[kind], fromNote: Boolean(note)
        };
    });
}
