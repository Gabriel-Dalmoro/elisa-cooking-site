import { getSupabaseAdmin } from '../supabase/admin';
import { listClientSelections } from '../db/selections';
import { listClientSessions } from '../db/sessions';
import { dishKey } from '../refunds/reheat';
import type { BookingSession, ClientSelection } from '../types/cooking-ops';

/**
 * The client's dishes over time (« Mes plats ») and their ♥ / « pas pour moi » (migration 020).
 * A rating belongs to a dish NAME (lower case, no accents), like the reheating notes: the same
 * curry on another week's menu shows the heart again.
 */
export type Rating = 'love' | 'nope';

export async function listRatings(clientId: string): Promise<Map<string, Rating>> {
    const { data, error } = await getSupabaseAdmin().from('dish_ratings').select('dish_key, rating').eq('client_id', clientId);
    if (error) return new Map(); // migration 020 not run yet: no ratings, nothing breaks
    return new Map((data as { dish_key: string; rating: Rating }[]).map(r => [r.dish_key, r.rating]));
}

/** null clears the rating. */
export async function setRating(clientId: string, dishName: string, rating: Rating | null): Promise<void> {
    const name = dishName.trim().slice(0, 200);
    const key = dishKey(name);
    if (!key) throw new Error('Plat inconnu');
    const db = getSupabaseAdmin().from('dish_ratings');
    const { error } = rating
        ? await db.upsert({ client_id: clientId, dish_key: key, dish_name: name, rating, updated_at: new Date().toISOString() }, { onConflict: 'client_id,dish_key' })
        : await db.delete().eq('client_id', clientId).eq('dish_key', key);
    if (error) throw new Error(/dish_ratings/.test(error.message) ? 'Lancez la migration 020 dans Supabase.' : error.message);
}

export interface PastWeek {
    weekStart: string;
    date: string;            // the session's date (YYYY-MM-DD), else the week's Monday
    label: string;           // « Mardi 8 décembre »
    dishes: { name: string; key: string; custom: boolean }[];
}

const mondayOf = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
};
const todayParis = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const longDay = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};

function dishesOf(sel: ClientSelection): PastWeek['dishes'] {
    const out = sel.selectedDishNames.filter(Boolean).map(name => ({ name, key: dishKey(name), custom: false }));
    if (sel.customDish) out.push({ name: sel.customDish, key: dishKey(sel.customDish), custom: true });
    return out;
}

/**
 * The weeks already cooked (the session's day has come), newest first. A week chosen but whose
 * session is still ahead is not « history » yet.
 */
export async function cookedWeeks(clientId: string): Promise<PastWeek[]> {
    const selections = await listClientSelections(clientId);
    if (!selections.length) return [];
    const earliest = selections[selections.length - 1].weekStart;
    const sessions = await listClientSessions(clientId, earliest).catch(() => [] as BookingSession[]);
    const byWeek = new Map<string, BookingSession>();
    for (const s of sessions) if (!byWeek.has(mondayOf(s.dateIso))) byWeek.set(mondayOf(s.dateIso), s);
    const today = todayParis();
    return selections.flatMap(sel => {
        const session = byWeek.get(sel.weekStart);
        // No session found (old weeks, calendar changes): the week counts once it is over
        const date = session ? session.dateIso : sel.weekStart;
        const done = session ? session.dateIso <= today : addDays(sel.weekStart, 6) < today;
        const dishes = dishesOf(sel);
        if (!done || !dishes.length) return [];
        return [{ weekStart: sel.weekStart, date, label: session ? longDay(session.dateIso) : `Semaine du ${longDay(sel.weekStart).replace(/^\w+ /, '')}`, dishes }];
    });
}

const addDays = (iso: string, n: number) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

/** « 09:00 » → « 9 h », « 14:30 » → « 14 h 30 » */
const hourLabel = (t: string) => {
    const m = /^(\d{1,2})[:h](\d{2})/.exec(t.trim());
    return m ? `${Number(m[1])} h${m[2] === '00' ? '' : ` ${m[2]}`}` : null;
};

/** The client's next sessions (today and after). */
export async function upcomingSessions(clientId: string, limit = 4): Promise<{ date: string; label: string; slot: string; arrival: string | null }[]> {
    const sessions = await listClientSessions(clientId, todayParis(), limit).catch(() => [] as BookingSession[]);
    return sessions.map(s => ({
        date: s.dateIso,
        label: longDay(s.dateIso),
        slot: s.timeSlot === 'Matin' ? 'le matin' : 'l’après-midi',
        arrival: hourLabel(s.arrivalTime || (s.startsAt ? new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(s.startsAt)) : ''))
    }));
}

/** A session cooked in the last few days, with dishes the client hasn't rated yet: « Comment c'était ? ». */
export const RATE_WINDOW_DAYS = 10;
export function weekToRate(weeks: PastWeek[], ratings: Map<string, Rating>): PastWeek | null {
    const w = weeks[0];
    if (!w || addDays(w.date, RATE_WINDOW_DAYS) < todayParis()) return null;
    return w.dishes.some(d => !ratings.has(d.key)) ? w : null;
}
