import { NextRequest, NextResponse } from 'next/server';
import { getCurrentStaff } from '@/lib/auth';
import { listStaff } from '@/lib/db/staff';
import { developerUserIds, exportData, isDeveloper, toCsv } from '@/lib/usage';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Developer only: the raw usage data, for analysis elsewhere (Sheets, Python, Claude…).
 * GET ?what=views|events|feedback|all &format=csv|json &days=7|30|90|365|0 (0 = all time)
 *     &who=team|<user id> &me=1 (include the developer's own rows)
 * CSV = one table; JSON = everything, plus the people list. Each row gets `person` and `is_developer`.
 */
const COLUMNS: Record<'views' | 'events' | 'feedback', string[]> = {
    views: ['id', 'started_at', 'person', 'staff_id', 'role', 'is_developer', 'page', 'path', 'device', 'seconds'],
    events: ['id', 'created_at', 'person', 'staff_id', 'is_developer', 'kind', 'page', 'target', 'action', 'status', 'ms', 'message', 'device'],
    feedback: ['id', 'created_at', 'person', 'staff_id', 'is_developer', 'author_role', 'page', 'message', 'user_agent']
};

export async function GET(req: NextRequest) {
    if (!isDeveloper(await getCurrentStaff())) return new NextResponse('Not found', { status: 404 });
    const p = req.nextUrl.searchParams;
    const what = (['views', 'events', 'feedback', 'all'] as const).find(w => w === p.get('what')) || 'all';
    const format = p.get('format') === 'csv' && what !== 'all' ? 'csv' : 'json';
    const d = Number(p.get('days'));
    const days = [7, 30, 90, 365, 0].includes(d) && p.get('days') !== null ? d : 30;
    const who = p.get('who') || 'team';
    const me = p.get('me') === '1';

    const [data, staff, devIds] = await Promise.all([exportData(days), listStaff().catch(() => []), developerUserIds()]);
    const names = new Map(staff.map(s => [s.userId, s.displayName || s.email]));
    const keep = (id: unknown, name: unknown) => {
        const key = typeof id === 'string' ? id : `name:${name || '—'}`;
        return (me || !devIds.has(key)) && (who === 'team' || key === who);
    };
    const enrich = (rows: Record<string, unknown>[], nameCol: string) => rows
        .filter(r => keep(r.staff_id, r[nameCol]))
        .map(r => ({ ...r, person: names.get(r.staff_id as string) || r[nameCol] || null, is_developer: typeof r.staff_id === 'string' && devIds.has(r.staff_id) }));
    const tables = {
        views: enrich(data.views, 'staff_name'),
        events: enrich(data.events, 'staff_name'),
        feedback: enrich(data.feedback, 'author_name')
    };

    const stamp = new Date().toISOString().slice(0, 10);
    const period = days ? `${days}d` : 'all-time';
    const file = `usage-${what}-${period}-${stamp}.${format}`;
    const headers = { 'Content-Disposition': `attachment; filename="${file}"`, 'Cache-Control': 'no-store' };

    if (format === 'csv' && what !== 'all') {
        return new NextResponse(toCsv(tables[what], COLUMNS[what]), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
    }
    const body = {
        exported_at: new Date().toISOString(),
        filter: { days: days || 'all', who, include_developer: me },
        notes: {
            timezone: 'All timestamps are UTC (ISO 8601).',
            views: 'One row per admin page opened. seconds = time the page was visible (null if the tab closed before it was sent).',
            events: 'kind: action = a save/send/delete that worked · error = an error the person saw (status 0 = no network) · slow = a load over 4 s. ms = duration.',
            feedback: 'Messages the team sent from the app’s feedback button.'
        },
        people: staff.map(s => ({ staff_id: s.userId, name: s.displayName || s.email, role: s.role, active: s.active, is_developer: devIds.has(s.userId) })),
        ...(what === 'all' ? tables : { [what]: tables[what] })
    };
    return new NextResponse(JSON.stringify(body, null, 2), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}
