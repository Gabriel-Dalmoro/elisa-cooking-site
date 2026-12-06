import { getSupabaseAdmin } from './supabase/admin';
import { isTestEnvironment } from './testMode';
import { NAV_GROUPS } from './adminNav';
import type { CurrentStaff } from './auth';

/**
 * Page usage of the team (migration 017): which admin pages Elisa and the chefs open, when and for
 * how long, to see what's really useful. Live site only; never previews, never the accounts listed
 * in DEVELOPER_EMAILS / ANALYTICS_EXCLUDE_EMAILS (Gabriel's).
 */
const emails = (v: string | undefined) => (v || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

/** The developer (Gabriel): DEVELOPER_EMAILS in Vercel. Sees the usage page, is never tracked. */
export function isDeveloper(staff: CurrentStaff | null): boolean {
    const list = emails(process.env.DEVELOPER_EMAILS || process.env.ANALYTICS_EXCLUDE_EMAILS);
    // The team record's e-mail or the login e-mail: either one counts (they can differ)
    return [staff?.email, staff?.loginEmail].some(e => !!e && list.includes(e.toLowerCase()));
}

export function shouldTrack(staff: CurrentStaff | null): boolean {
    if (!staff || staff.isPreview || isTestEnvironment() || isDeveloper(staff)) return false;
    const excluded = emails(process.env.ANALYTICS_EXCLUDE_EMAILS);
    return ![staff.email, staff.loginEmail].some(e => !!e && excluded.includes(e.toLowerCase()));
}

/** « /admin/cuisine/3f2a… » → « /admin/cuisine/[id] » (one page, whatever the client). */
export function pageOf(path: string): string {
    const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
    return clean.split('/').map((seg, i) => (i > 2 && seg ? '[id]' : seg)).join('/');
}

const LABELS: Record<string, string> = {
    '/admin/cuisine/[id]': 'Fiche cuisine',
    '/admin/clients/[id]': 'Fiche client',
    '/admin/login': 'Connexion'
};
export function pageLabel(page: string): string {
    if (LABELS[page]) return LABELS[page];
    for (const g of NAV_GROUPS) for (const i of g.items) if (i.href.split('?')[0] === page) return i.label;
    return page.replace('/admin/', '').replace(/-/g, ' ') || 'Accueil';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function recordView(staff: CurrentStaff, id: string, path: string, device: string): Promise<void> {
    if (!UUID.test(id) || !path.startsWith('/')) return;
    await getSupabaseAdmin().from('page_views').insert({
        id, staff_id: UUID.test(staff.userId) ? staff.userId : null, staff_name: staff.displayName || staff.email, role: staff.role,
        path: path.split('?')[0].slice(0, 200), page: pageOf(path).slice(0, 200), device: device === 'phone' ? 'phone' : 'computer'
    });
}

export async function recordTime(staff: CurrentStaff, id: string, seconds: number): Promise<void> {
    if (!UUID.test(id) || !Number.isFinite(seconds)) return;
    const q = getSupabaseAdmin().from('page_views').update({ seconds: Math.max(0, Math.min(Math.round(seconds), 4 * 3600)) }).eq('id', id);
    await (UUID.test(staff.userId) ? q.eq('staff_id', staff.userId) : q);
}

export interface View { staff_name: string | null; role: string | null; page: string; device: string | null; started_at: string; seconds: number | null }

export async function listViews(days: number): Promise<View[]> {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const out: View[] = [];
    // In pages of 1 000 (the database's limit per request)
    for (let from = 0; from < 20000; from += 1000) {
        const { data, error } = await getSupabaseAdmin().from('page_views').select('staff_name, role, page, device, started_at, seconds')
            .gte('started_at', since).order('started_at', { ascending: false }).range(from, from + 999);
        if (error) throw new Error(/page_views/.test(error.message) ? 'Lancez la migration 017 dans Supabase.' : error.message);
        out.push(...(data as View[]));
        if (!data || data.length < 1000) break;
    }
    return out;
}
