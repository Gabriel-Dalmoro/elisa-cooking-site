import { getSupabaseAdmin } from '../supabase/admin';
import { BUSINESS_ID } from '../db/booking';
import type { WeeklyDish } from '../types/cooking-ops';

/**
 * The « Guide de réchauffage & dégustation », as Elisa writes it (her weekly PDFs):
 * - per week, « En direct de la cuisine : Le Conseil de la Cheffe » — a greeting and a few tips;
 * - per dish, a card: DLC (days in the fridge), freezing (« jusqu'à 2 mois », or why not), and one or
 *   more ways to reheat it (« Four (Recommandé) : … », « Micro-ondes : … », « Salade : NE PAS RÉCHAUFFER »).
 *
 * A dish card is written once and comes back by itself every time the dish is on the menu again
 * (found by the dish's name). A new dish starts from the template of its kind, taken from her own
 * guides, for her to adjust.
 */

export type ReheatKind = 'viande' | 'vegetarien' | 'poisson' | 'vegan' | 'autre';
export const KIND_ORDER: ReheatKind[] = ['viande', 'vegetarien', 'poisson', 'vegan', 'autre'];
export const KIND_LABEL: Record<ReheatKind, string> = { viande: 'Viande', poisson: 'Poisson', vegetarien: 'Végétarien', vegan: 'Végan', autre: 'Autres plats' };

export interface ReheatMethod { label: string; text: string }

/** Starting point for a dish never written before (from Elisa's guides of November). */
export const KIND_TEMPLATE: Record<ReheatKind, ReheatMethod[]> = {
    viande: [
        { label: 'Poêle / Casserole (Recommandé)', text: 'Réchauffer à feu doux 5 à 6 min à couvert avec un filet d’eau, sans surcuire la viande.' },
        { label: 'Micro-ondes', text: '2 à 3 min à 700W sous couvercle en mélangeant à mi-parcours.' }
    ],
    vegetarien: [
        { label: 'Poêle / Casserole (Recommandé)', text: 'Réchauffer 4 à 6 min à feu doux avec 1 à 2 c.à.s. d’eau pour lier la sauce.' },
        { label: 'Micro-ondes', text: '2 à 3 min à 750W en mélangeant à mi-parcours.' }
    ],
    poisson: [
        { label: 'Four doux (Recommandé)', text: 'Couvrir d’un papier cuisson et réchauffer 10 à 12 min à 150 °C pour garder le poisson moelleux.' },
        { label: 'Micro-ondes', text: '1 min 30 à 2 min à 600W sous couvercle en surveillant le poisson.' }
    ],
    vegan: [
        { label: 'Casserole (Recommandé)', text: 'Réchauffer à feu doux 5 à 7 min en remuant, avec une cuillère d’eau ou de bouillon.' },
        { label: 'Micro-ondes', text: '2 à 3 min à 750W sous couvercle en remuant à mi-cuisson.' }
    ],
    autre: [
        { label: 'Casserole (Recommandé)', text: 'Réchauffer à feu doux en remuant jusqu’à ce que le plat soit bien chaud à cœur.' },
        { label: 'Micro-ondes', text: '2 à 3 min à 750W sous couvercle.' }
    ]
};

export const DEFAULT_GREETING = 'Bonjour à toutes et à tous ! Voici mes astuces pour préserver au mieux vos plats :';
export const DEFAULT_CLOSING = 'Toute l’équipe d’Elisa Batch Cooking vous souhaite une excellente semaine gourmande et un très bon appétit !';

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
const needs016 = (m: string) => (/dish_reheat_notes|guide_weeks|reheat_guide|methods|fridge_text/.test(m) ? 'Lancez la migration 016 dans Supabase.' : m);

// ---------------------------------------------------------------- dish cards

export interface DishCard {
    methods: ReheatMethod[];
    fridgeText: string | null;   // « 3 à 4 jours » (null = the dish's own days)
    freezable: boolean | null;   // null = the dish's own setting
    freezeText: string | null;   // « jusqu'à 2 mois » / « altération du labneh »
    warning: string | null;      // « Frais recommandé »
}

interface CardRow { dish_key: string; dish_name: string; note: string | null; methods: ReheatMethod[] | null; fridge_text: string | null; freezable: boolean | null; freeze_text: string | null; warning: string | null; updated_at: string }

export async function dishCards(names: string[]): Promise<Map<string, DishCard & { updatedAt: string }>> {
    const keys = [...new Set(names.map(dishKey))].filter(Boolean);
    if (!keys.length) return new Map();
    const { data, error } = await db().from('dish_reheat_notes').select('*').eq('business_id', BUSINESS_ID).in('dish_key', keys);
    if (error || !data) return new Map();
    return new Map((data as CardRow[]).map(r => [r.dish_key, {
        // A card from the first version (one sentence) becomes one method
        methods: r.methods?.length ? r.methods : r.note ? [{ label: 'Réchauffage', text: r.note }] : [],
        fridgeText: r.fridge_text, freezable: r.freezable, freezeText: r.freeze_text, warning: r.warning, updatedAt: r.updated_at
    }]));
}

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function saveDishCard(name: string, card: Partial<DishCard>): Promise<void> {
    const key = dishKey(name);
    if (!key) throw new Error('Plat sans nom');
    const methods = (Array.isArray(card.methods) ? card.methods : [])
        .map(m => ({ label: clip(m?.label, 80), text: clip(m?.text, 600) }))
        .filter(m => m.label || m.text).slice(0, 4);
    const { error } = await db().from('dish_reheat_notes').upsert({
        business_id: BUSINESS_ID, dish_key: key, dish_name: name.trim(), note: null, methods,
        fridge_text: clip(card.fridgeText, 40) || null,
        freezable: typeof card.freezable === 'boolean' ? card.freezable : null,
        freeze_text: clip(card.freezeText, 120) || null,
        warning: clip(card.warning, 80) || null,
        updated_at: new Date().toISOString()
    }, { onConflict: 'business_id,dish_key' });
    if (error) throw new Error(needs016(error.message));
}

// ---------------------------------------------------------------- the week's « Conseil de la Cheffe »

export interface GuideTip { title: string; text: string }
export interface GuideWeek { greeting: string; tips: GuideTip[] }

export async function getGuideWeek(weekStart: string): Promise<GuideWeek & { saved: boolean }> {
    const { data } = await db().from('guide_weeks').select('greeting, tips').eq('business_id', BUSINESS_ID).eq('week_start', weekStart).maybeSingle();
    const d = data as { greeting: string | null; tips: GuideTip[] | null } | null;
    return { greeting: d?.greeting || DEFAULT_GREETING, tips: d?.tips || [], saved: Boolean(d) };
}

export async function saveGuideWeek(weekStart: string, week: Partial<GuideWeek>): Promise<void> {
    const tips = (Array.isArray(week.tips) ? week.tips : [])
        .map(t => ({ title: clip(t?.title, 80), text: clip(t?.text, 500) })).filter(t => t.title || t.text).slice(0, 5);
    const { error } = await db().from('guide_weeks').upsert({
        business_id: BUSINESS_ID, week_start: weekStart, greeting: clip(week.greeting, 400) || null, tips, updated_at: new Date().toISOString()
    }, { onConflict: 'business_id,week_start' });
    if (error) throw new Error(needs016(error.message));
}

export async function getClosing(): Promise<string> {
    const { data } = await db().from('businesses').select('reheat_guide').eq('id', BUSINESS_ID).maybeSingle();
    return (data as { reheat_guide?: { closing?: string } } | null)?.reheat_guide?.closing || DEFAULT_CLOSING;
}

export async function saveClosing(closing: string): Promise<void> {
    const { error } = await db().from('businesses').update({ reheat_guide: { closing: clip(closing, 300) || DEFAULT_CLOSING } }).eq('id', BUSINESS_ID);
    if (error) throw new Error(needs016(error.message));
}

// ---------------------------------------------------------------- a dish, ready for the guide

export interface GuideDish {
    name: string;
    kind: ReheatKind;
    fridgeText: string | null;   // « 3 jours » / « 3 à 4 jours »
    freezable: boolean | null;
    freezeText: string | null;
    warning: string | null;
    methods: ReheatMethod[];
    // its own card · the card of the dish it was adapted from · the template of its kind (to check)
    source: 'card' | 'inherited' | 'template';
    updatedAt: string | null;
    versionOf: string | null;     // a modified dish (diet version, renamed for a client): the original's name
    versionLabel: string | null;  // « Sans gluten », « Renommé »…
}

/** A dish for the guide; a modified dish says what it was modified from. */
export type GuideInput = WeeklyDish & {
    baseName?: string;        // the original dish (its card is used until this version has its own)
    versionLabel?: string;
    replacement?: boolean;    // a different dish altogether: starts from the template, never the original's card
};

/**
 * Each dish with its card. A modified dish (diet version, renamed) has its own card once Elisa writes
 * one; until then it takes the card of the dish it comes from. Otherwise: the template of its kind
 * and the dish's own DLC / freezing.
 */
export async function guideDishes(dishes: GuideInput[]): Promise<GuideDish[]> {
    const named = dishes.filter(d => d.name);
    const cards = await dishCards(named.flatMap(d => (d.baseName ? [d.name, d.baseName] : [d.name])));
    return named.map(d => {
        const kind = kindOf(d.category);
        const own = cards.get(dishKey(d.name));
        const isVersion = Boolean(d.baseName && dishKey(d.baseName) !== dishKey(d.name)) || Boolean(d.versionLabel);
        const fromOriginal = !own?.methods.length && d.baseName && !d.replacement ? cards.get(dishKey(d.baseName)) : undefined;
        const card = own?.methods.length ? own : fromOriginal?.methods.length ? fromOriginal : own;
        const days = d.fridgeDays ? `${d.fridgeDays} jour${d.fridgeDays > 1 ? 's' : ''}` : null;
        return {
            name: d.name, kind,
            fridgeText: card?.fridgeText || days,
            freezable: card?.freezable ?? d.freezable ?? null,
            freezeText: card?.freezeText || null,
            warning: card?.warning || null,
            methods: card?.methods.length ? card.methods : KIND_TEMPLATE[kind],
            source: own?.methods.length ? 'card' : fromOriginal?.methods.length ? 'inherited' : 'template',
            updatedAt: card?.updatedAt || null,
            versionOf: isVersion ? d.baseName || null : null,
            versionLabel: isVersion ? d.versionLabel || null : null
        };
    });
}
