import { getSupabaseAdmin } from '../supabase/admin';
import { getWeekBoundsForStart } from '../dateUtils';
import { heartKey, type PastWeekChoice } from '../hearts';

/**
 * ♥ from the client's choice link (migration 024), and the client's past choices for « Mes plats ».
 * Before migration 024 the hearts simply read as empty, and saving one says to run it.
 */

export interface Heart { key: string; name: string }

export async function listHearts(clientId: string): Promise<Heart[]> {
    const { data, error } = await getSupabaseAdmin()
        .from('client_hearts')
        .select('dish_key, dish_name')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false });
    if (error) return [];
    return (data as { dish_key: string; dish_name: string }[]).map(r => ({ key: r.dish_key, name: r.dish_name }));
}

export async function setHeart(clientId: string, name: string, on: boolean): Promise<void> {
    const clean = name.trim().slice(0, 300);
    const key = heartKey(clean);
    if (!key) return;
    const db = getSupabaseAdmin().from('client_hearts');
    const { error } = on
        ? await db.upsert({ client_id: clientId, dish_key: key, dish_name: clean }, { onConflict: 'client_id,dish_key' })
        : await db.delete().eq('client_id', clientId).eq('dish_key', key);
    if (error) throw new Error(/client_hearts/.test(error.message) ? 'Lancez la migration 024 dans Supabase.' : error.message);
}

/** The client's choices of earlier weeks, most recent first (their own dish names, plus their custom dish). */
export async function listPastChoices(clientId: string, beforeWeekStart: string, max = 12): Promise<PastWeekChoice[]> {
    const { data, error } = await getSupabaseAdmin()
        .from('client_selections')
        .select('week_start, selected_dish_names, dish_notes')
        .eq('client_id', clientId)
        .lt('week_start', beforeWeekStart)
        .order('week_start', { ascending: false })
        .limit(max);
    if (error) return [];
    return (data as { week_start: string; selected_dish_names: unknown; dish_notes: unknown }[]).map(r => {
        const names = Array.isArray(r.selected_dish_names) ? r.selected_dish_names.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : [];
        const notes = r.dish_notes && typeof r.dish_notes === 'object' ? (r.dish_notes as Record<string, unknown>) : {};
        const custom = typeof notes.__custom_dish__ === 'string' ? notes.__custom_dish__.trim() : '';
        return {
            weekStart: r.week_start,
            weekLabel: getWeekBoundsForStart(r.week_start).weekLabel,
            dishes: custom ? [...names, custom] : names
        };
    }).filter(w => w.dishes.length > 0);
}

/** Every client's ♥ dishes (client id → names), for the clients page. Empty before migration 024. */
export async function listAllHearts(): Promise<Record<string, string[]>> {
    const { data, error } = await getSupabaseAdmin()
        .from('client_hearts')
        .select('client_id, dish_name')
        .order('created_at', { ascending: false });
    if (error) return {};
    const out: Record<string, string[]> = {};
    for (const r of data as { client_id: string; dish_name: string }[]) (out[r.client_id] ||= []).push(r.dish_name);
    return out;
}
