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

export interface View { staff_id: string | null; staff_name: string | null; role: string | null; path?: string; page: string; device: string | null; started_at: string; seconds: number | null }

export async function listViews(days: number): Promise<View[]> {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const out: View[] = [];
    // In pages of 1 000 (the database's limit per request)
    for (let from = 0; from < 20000; from += 1000) {
        const { data, error } = await getSupabaseAdmin().from('page_views').select('staff_id, staff_name, role, page, device, started_at, seconds')
            .gte('started_at', since).order('started_at', { ascending: false }).range(from, from + 999);
        if (error) throw new Error(/page_views/.test(error.message) ? 'Lancez la migration 017 dans Supabase.' : error.message);
        out.push(...(data as View[]));
        if (!data || data.length < 1000) break;
    }
    return out;
}

// ---------------------------------------------------------------- actions and errors (migration 019)

export type EventKind = 'action' | 'error' | 'slow';
export interface AppEvent {
    staff_id: string | null; staff_name: string | null; kind: EventKind; page: string | null; target: string | null;
    action: string | null; status: number | null; ms: number | null; message: string | null; device: string | null; created_at: string;
}

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : null);
/** « /api/admin/leads/3f2a…/x » → « /api/admin/leads/[id]/x » (no client ids or tokens kept) */
export function apiPathOf(path: string): string {
    return path.split('?')[0].split('/').map((seg, i) => (i > 3 && (/\d/.test(seg) && seg.length > 6 || seg.length > 20) ? '[id]' : seg)).join('/').slice(0, 160);
}

export async function recordEvent(staff: CurrentStaff, e: Record<string, unknown>): Promise<void> {
    const kind = e.kind === 'action' || e.kind === 'error' || e.kind === 'slow' ? e.kind : null;
    if (!kind) return;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(0, Math.min(v, 10_000_000))) : null);
    await getSupabaseAdmin().from('app_events').insert({
        staff_id: UUID.test(staff.userId) ? staff.userId : null, staff_name: staff.displayName || staff.email, kind,
        page: typeof e.page === 'string' ? pageOf(e.page).slice(0, 200) : null,
        target: typeof e.target === 'string' ? apiPathOf(e.target) : clip(e.target, 160),
        action: clip(e.action, 60), status: num(e.status), ms: num(e.ms), message: clip(e.message, 300),
        device: e.device === 'phone' ? 'phone' : 'computer'
    });
}

export async function listEvents(days: number): Promise<{ events: AppEvent[]; missing: boolean }> {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const { data, error } = await getSupabaseAdmin().from('app_events').select('staff_id, staff_name, kind, page, target, action, status, ms, message, device, created_at')
        .gte('created_at', since).order('created_at', { ascending: false }).limit(5000);
    if (error) return { events: [], missing: true };
    return { events: data as AppEvent[], missing: false };
}

export interface FeedbackRow { staff_id: string | null; author_name: string | null; page: string | null; message: string; created_at: string }
export async function listTeamFeedback(days: number): Promise<FeedbackRow[]> {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const { data } = await getSupabaseAdmin().from('feedback').select('staff_id, author_name, page, message, created_at')
        .eq('is_test', false).gte('created_at', since).order('created_at', { ascending: false }).limit(200);
    return (data || []) as FeedbackRow[];
}

/** The developer accounts (DEVELOPER_EMAILS), to hide their own visits by default. */
export function developerEmailList(): string[] {
    return emails(process.env.DEVELOPER_EMAILS || process.env.ANALYTICS_EXCLUDE_EMAILS);
}

/** The developer's user ids (team record or login e-mail in DEVELOPER_EMAILS), to hide past visits. */
export async function developerUserIds(): Promise<Set<string>> {
    const list = developerEmailList().map(e => e.toLowerCase());
    const ids = new Set<string>();
    if (!list.length) return ids;
    const db = getSupabaseAdmin();
    try {
        const { data } = await db.from('staff').select('user_id, email');
        for (const r of (data || []) as { user_id: string; email: string | null }[]) if (r.email && list.includes(r.email.toLowerCase())) ids.add(r.user_id);
    } catch { /* keep going */ }
    try {
        const { data } = await db.auth.admin.listUsers({ perPage: 200 });
        for (const u of data?.users || []) if (u.email && list.includes(u.email.toLowerCase())) ids.add(u.id);
    } catch { /* keep going */ }
    return ids;
}
