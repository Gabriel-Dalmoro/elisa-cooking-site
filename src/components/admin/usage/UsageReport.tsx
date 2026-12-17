import { NAV_GROUPS } from '@/lib/adminNav';
import { developerUserIds, listEvents, listTeamFeedback, listViews, pageLabel, type AppEvent, type FeedbackRow, type View } from '@/lib/usage';
import { listStaff } from '@/lib/db/staff';

/**
 * The alpha test, seen from the developer's side (developer only, /admin/usage), in English: who uses
 * what, what they did step by step, what went wrong, what they said. Filter by person; your own
 * visits are hidden unless « Include me » is on. Page names stay in French (they're the app's names).
 */
const fmtMin = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const hourOf = (iso: string) => Number(new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
const shortDay = (key: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`));
const when = (iso: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));
const clock = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));
const ago = (iso: string) => {
    const h = (Date.now() - Date.parse(iso)) / 3600000;
    return h < 1 ? 'less than 1 h ago' : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};
const COLORS = ['#E1567A', '#0EA5E9', '#F59E0B', '#10B981', '#8B5CF6'];
const SESSION_GAP_MS = 30 * 60000;   // more than 30 min without anything: a new visit
const BOUNCE_S = 10;                 // left within 10 s: opened by mistake, or not what they expected
export const PERIODS: [number, string][] = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last year'], [0, 'All time']];

/** Which part of the app an API call belongs to. */
const FEATURES: [string, string][] = [
    ['/api/admin/leads', 'Demandes'], ['/api/booking', 'Client booking page'], ['/api/admin/availability', 'Disponibilités'],
    ['/api/admin/apres-seance', 'Après la séance'], ['/api/admin/refunds', 'Remboursements'], ['/api/admin/guide', 'Guide de réchauffage'], ['/api/admin/mail', 'E-mails'],
    ['/api/admin/invoicing', 'Facturation'], ['/api/admin/feedback', 'Feedback to you'], ['/api/admin/gift-card', 'Cartes cadeaux'],
    ['/api/admin/preferences', 'Shortcuts'], ['/api/admin/todo', 'To-do card'], ['/api/cooking-ops', 'Planning / cuisine']
];
const featureOf = (target: string | null) => {
    const path = (target || '').split(' ')[1] || '';
    return FEATURES.find(([p]) => path.startsWith(p))?.[1] || path.replace('/api/', '') || 'Page';
};
const ACTION_LABELS: Record<string, string> = {
    confirm: 'accept', refuse: 'refuse', release: 'release', paid: 'mark paid', lost: 'mark lost', reopen: 'reopen', notes: 'note',
    POST: 'create / send', PUT: 'save', PATCH: 'edit', DELETE: 'delete'
};
const actionOf = (e: AppEvent) => ACTION_LABELS[e.action || ''] || e.action || ACTION_LABELS[(e.target || '').split(' ')[0]] || 'action';

type StepKind = 'page' | AppEvent['kind'];
type Step = { at: string; kind: StepKind; text: string; detail?: string };
interface Visit { key: string; who: string; start: string; end: number; device: string; steps: Step[]; seconds: number }

export default async function UsageReport({ days, who, me }: { days: number; who: string; me: boolean }) {
    let allViews: View[] = [];
    let problem: string | null = null;
    try { allViews = await listViews(days); } catch (e) { problem = e instanceof Error ? e.message : 'Could not read the data'; }
    const [{ events: allEvents, missing: eventsMissing }, allFeedback, staff, devIds] = await Promise.all([
        listEvents(days), listTeamFeedback(days).catch(() => [] as FeedbackRow[]), listStaff().catch(() => []), developerUserIds()
    ]);

    // People: the team; the developer's own visits are hidden unless « Avec moi »
    const keyOf = (id: string | null, name: string | null) => id || `name:${name || '—'}`;
    const isDev = (key: string) => devIds.has(key);
    const everyone = new Map<string, string>();
    for (const s of staff) if (s.active) everyone.set(s.userId, s.displayName || s.email || '—');
    for (const v of allViews) { const k = keyOf(v.staff_id, v.staff_name); if (!everyone.has(k)) everyone.set(k, v.staff_name || '—'); }
    const people = [...everyone.entries()].filter(([k]) => me || !isDev(k));
    const peopleKeys = new Set(people.map(([k]) => k));
    const scope = who !== 'team' && peopleKeys.has(who) ? who : 'team';
    const inScope = (id: string | null, name: string | null) => {
        const k = keyOf(id, name);
        return (me || !isDev(k)) && (scope === 'team' || k === scope);
    };
    const nameOf = (id: string | null, name: string | null) => everyone.get(keyOf(id, name)) || name || '—';
    const colorOf = (key: string) => COLORS[Math.max(0, people.findIndex(([k]) => k === key)) % COLORS.length];

    const views = allViews.filter(v => inScope(v.staff_id, v.staff_name));
    const events = allEvents.filter(e => inScope(e.staff_id, e.staff_name));
    const feedback = allFeedback.filter(f => inScope(f.staff_id, f.author_name));
    const shown = people.filter(([k]) => scope === 'team' || k === scope);

    // ---- visits: pages and events in time order, a new visit after 30 min of nothing
    const visits: Visit[] = [];
    for (const [key, name] of shown) {
        const items = [
            ...views.filter(v => keyOf(v.staff_id, v.staff_name) === key).map(v => ({
                at: v.started_at, kind: 'page' as StepKind, text: pageLabel(v.page), detail: v.seconds != null ? fmtMin(v.seconds) : undefined, device: v.device, seconds: v.seconds || 0
            })),
            ...events.filter(e => keyOf(e.staff_id, e.staff_name) === key).map(e => ({
                at: e.created_at, kind: e.kind as StepKind, device: e.device, seconds: 0,
                text: e.kind === 'action' ? `${featureOf(e.target)} · ${actionOf(e)}` : e.kind === 'slow' ? `Slow: ${featureOf(e.target)}` : `Error: ${e.message || featureOf(e.target)}`,
                detail: e.ms != null ? fmtMin(e.ms / 1000) : undefined
            }))
        ].sort((a, b) => a.at.localeCompare(b.at));
        let cur: Visit | null = null;
        for (const it of items) {
            const t = Date.parse(it.at);
            if (!cur || t - cur.end > SESSION_GAP_MS) {
                cur = { key, who: name, start: it.at, end: t, device: it.device || 'computer', steps: [], seconds: 0 };
                visits.push(cur);
            }
            cur.steps.push({ at: it.at, kind: it.kind, text: it.text, detail: it.detail });
            cur.end = Math.max(cur.end, t + it.seconds * 1000);
            cur.seconds += it.seconds;
        }
    }
    visits.sort((a, b) => b.start.localeCompare(a.start));

    // ---- per person
    const persons = shown.map(([key, name]) => {
        const mine = views.filter(v => keyOf(v.staff_id, v.staff_name) === key);
        const myVisits = visits.filter(v => v.key === key);
        const myEvents = events.filter(e => keyOf(e.staff_id, e.staff_name) === key);
        return {
            key, name, views: mine.length, visits: myVisits.length,
            days: new Set(mine.map(v => dayKey(v.started_at))).size,
            seconds: mine.reduce((s, v) => s + (v.seconds || 0), 0),
            avgVisit: myVisits.length ? myVisits.reduce((s, v) => s + v.seconds, 0) / myVisits.length : 0,
            actions: myEvents.filter(e => e.kind === 'action').length,
            errors: myEvents.filter(e => e.kind === 'error').length,
            last: [mine[0]?.started_at, myEvents[0]?.created_at].filter(Boolean).sort().pop() || '',
            phone: Math.round((mine.filter(v => v.device === 'phone').length / Math.max(1, mine.length)) * 100)
        };
    }).filter(p => p.views || p.actions || scope !== 'team');

    // ---- problems: errors grouped by what was shown
    const errorGroups = new Map<string, { message: string; where: string; count: number; last: string; people: Set<string>; status: number | null }>();
    for (const e of events.filter(x => x.kind === 'error')) {
        const k = `${e.message}|${e.target}`;
        const g = errorGroups.get(k) || {
            message: e.message || `Error ${e.status ?? ''}`.trim(),
            where: [e.page ? pageLabel(e.page) : '', e.target && e.target !== 'page' ? featureOf(e.target) : ''].filter(Boolean).join(' · '),
            count: 0, last: e.created_at, people: new Set<string>(), status: e.status
        };
        g.count++; g.people.add(nameOf(e.staff_id, e.staff_name)); if (e.created_at > g.last) g.last = e.created_at;
        errorGroups.set(k, g);
    }
    const errors = [...errorGroups.values()].sort((a, b) => b.last.localeCompare(a.last));
    const slow = events.filter(e => e.kind === 'slow');

    // ---- what they do: actions per feature
    const featureMap = new Map<string, { count: number; by: Map<string, number>; last: string; ms: number }>();
    for (const e of events.filter(x => x.kind === 'action')) {
        const f = featureOf(e.target);
        const g = featureMap.get(f) || { count: 0, by: new Map<string, number>(), last: e.created_at, ms: 0 };
        g.count++; g.ms += e.ms || 0;
        const a = actionOf(e); g.by.set(a, (g.by.get(a) || 0) + 1);
        if (e.created_at > g.last) g.last = e.created_at;
        featureMap.set(f, g);
    }
    const features = [...featureMap.entries()].sort((a, b) => b[1].count - a[1].count);

    // ---- pages
    const pages = new Map<string, { views: number; seconds: number; timed: number; last: string; by: Record<string, number>; bounces: number }>();
    for (const v of views) {
        const p = pages.get(v.page) || { views: 0, seconds: 0, timed: 0, last: v.started_at, by: {}, bounces: 0 };
        p.views++;
        if (v.seconds != null) { p.seconds += v.seconds; p.timed++; if (v.seconds < BOUNCE_S) p.bounces++; }
        if (v.started_at > p.last) p.last = v.started_at;
        const k = keyOf(v.staff_id, v.staff_name);
        p.by[k] = (p.by[k] || 0) + 1;
        pages.set(v.page, p);
    }
    const ranked = [...pages.entries()].sort((a, b) => b[1].views - a[1].views);
    const maxViews = ranked[0]?.[1].views || 1;

    // ---- usual paths: where a visit starts, and page → next page
    const flows = new Map<string, number>();
    const firstPages = new Map<string, number>();
    for (const v of visits) {
        const seq = v.steps.filter(s => s.kind === 'page').map(s => s.text);
        if (seq[0]) firstPages.set(seq[0], (firstPages.get(seq[0]) || 0) + 1);
        for (let i = 1; i < seq.length; i++) {
            if (seq[i] === seq[i - 1]) continue;
            const k = `${seq[i - 1]} → ${seq[i]}`;
            flows.set(k, (flows.get(k) || 0) + 1);
        }
    }
    const topFlows = [...flows.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const topFirst = [...firstPages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

    const menuPages = NAV_GROUPS.flatMap(g => g.items).map(i => ({ page: i.href.split('?')[0], label: i.label }));
    const never = menuPages.filter(m => !pages.has(m.page));

    const span = days ? Math.min(days, 30) : 30;
    const dayKeys = Array.from({ length: span }, (_, i) => dayKey(new Date(Date.now() - (span - 1 - i) * 86400000).toISOString()));
    const perDay = dayKeys.map(k => ({ k, by: shown.map(([key]) => views.filter(v => dayKey(v.started_at) === k && keyOf(v.staff_id, v.staff_name) === key).length) }));
    const maxDay = Math.max(1, ...perDay.map(x => x.by.reduce((a, b) => a + b, 0)));
    const perHour = Array.from({ length: 24 }, (_, h) => views.filter(v => hourOf(v.started_at) === h).length);
    const maxHour = Math.max(1, ...perHour);

    const href = (o: { days?: number; who?: string; me?: boolean }) => {
        const q = new URLSearchParams({ days: String(o.days ?? days), who: o.who ?? scope });
        if (o.me ?? me) q.set('me', '1');
        return `/admin/usage?${q}`;
    };
    const periodLabel = PERIODS.find(([n]) => n === days)?.[1] || `${days} days`;
    const exportHref = (what: string, format: string) => {
        const q = new URLSearchParams({ what, format, days: String(days), who: scope });
        if (me) q.set('me', '1');
        return `/api/admin/usage/export?${q}`;
    };
    const chip = (on: boolean) => `h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${on ? 'bg-stone-900 text-white' : 'bg-white border border-stone-200 text-stone-600 hover:border-stone-300'}`;
    const card = 'rounded-3xl border border-stone-200 bg-white p-5 sm:p-6';
    const nothing = views.length === 0 && events.length === 0 && feedback.length === 0;
    const stepTone: Record<StepKind, string> = { page: 'text-stone-800', action: 'text-emerald-700', error: 'text-red-700 font-semibold', slow: 'text-amber-700' };
    const stepDot: Record<StepKind, string> = { page: 'bg-stone-300', action: 'bg-emerald-500', error: 'bg-red-500', slow: 'bg-amber-400' };
    const teamLabel = people.filter(([k]) => !isDev(k)).map(([, n]) => n.split(/\s+/)[0]).join(' + ') || 'The team';

    return (
        <div className="text-stone-800 font-sans pb-10 px-4">
            <div className="max-w-5xl mx-auto space-y-6">
                {/* Filters */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <nav className="flex flex-wrap gap-1.5">
                        <a href={href({ who: 'team' })} className={chip(scope === 'team')}>{me ? 'Everyone' : teamLabel}</a>
                        {people.map(([k, n]) => (
                            <a key={k} href={href({ who: k })} className={chip(scope === k)}>
                                <span className="w-2 h-2 rounded-full" style={{ background: colorOf(k) }} />{n}{isDev(k) ? ' (you)' : ''}
                            </a>
                        ))}
                        <a href={href({ me: !me, who: me && isDev(scope) ? 'team' : scope })} className={chip(me)} title="Your own visits, hidden by default">{me ? '✓ Include me' : '+ Include me'}</a>
                    </nav>
                    <nav className="flex gap-1 p-1 rounded-full bg-stone-100 self-start">
                        {PERIODS.map(([n, label]) => (
                            <a key={n} href={href({ days: n })} className={`h-8 px-3 rounded-full text-xs font-semibold flex items-center ${n === days ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500'}`}>{label}</a>
                        ))}
                    </nav>
                </div>
                <p className="text-sm text-stone-500 -mt-2">
                    {visits.length} visits · {views.length} pages · {events.filter(e => e.kind === 'action').length} actions · {periodLabel.toLowerCase()} · live site only{me ? '' : ' · without your visits'}
                </p>

                {problem && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">{problem}</div>}
                {eventsMissing && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">To see actions and errors, run migration <strong>019</strong> in Supabase.</div>}
                {!problem && nothing && <div className={card}><p className="text-stone-600">Nothing yet for this filter. Elisa’s and the chefs’ visits show up here as soon as they use the live site.</p></div>}

                {!nothing && (
                    <>
                        {/* People */}
                        <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {persons.map(p => (
                                <a key={p.key} href={href({ who: p.key })} className={`${card} block hover:border-stone-300`}>
                                    <p className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: colorOf(p.key) }} /><span className="font-serif font-semibold text-xl text-stone-900">{p.name}</span></p>
                                    <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm">
                                        <dt className="text-stone-500">Visits</dt><dd className="font-semibold text-right">{p.visits} <span className="font-normal text-stone-400">· {fmtMin(p.avgVisit)} avg</span></dd>
                                        <dt className="text-stone-500">Active days</dt><dd className="font-semibold text-right">{p.days}{days ? ` / ${days}` : ''}</dd>
                                        <dt className="text-stone-500">Pages opened</dt><dd className="font-semibold text-right">{p.views}</dd>
                                        <dt className="text-stone-500">Actions</dt><dd className="font-semibold text-right">{p.actions}</dd>
                                        <dt className="text-stone-500">Errors seen</dt><dd className={`font-semibold text-right ${p.errors ? 'text-red-600' : ''}`}>{p.errors}</dd>
                                        <dt className="text-stone-500">Time spent</dt><dd className="font-semibold text-right">{fmtMin(p.seconds)}</dd>
                                        <dt className="text-stone-500">On phone</dt><dd className="font-semibold text-right">{p.phone} %</dd>
                                        <dt className="text-stone-500">Last seen</dt><dd className="font-semibold text-right">{p.last ? ago(p.last) : '—'}</dd>
                                    </dl>
                                </a>
                            ))}
                        </section>

                        {/* What went wrong */}
                        <section className={card}>
                            <h2 className="t-label mb-1">What went wrong</h2>
                            <p className="t-meta mb-3">Errors they saw (a save that failed, a page that crashed) and slow loads. Fix these first.</p>
                            {eventsMissing ? <p className="text-sm text-stone-500">Run migration 019.</p> : errors.length === 0 && slow.length === 0 ? <p className="text-sm text-emerald-700">No errors in this period.</p> : (
                                <div className="divide-y divide-stone-100">
                                    {errors.slice(0, 25).map((g, i) => (
                                        <div key={i} className="py-2.5 grid sm:grid-cols-[1fr_auto] gap-x-4 gap-y-0.5">
                                            <span className="text-sm">
                                                <span className="font-semibold text-red-700">{g.message}</span>{g.status ? <span className="t-meta"> · {g.status}</span> : null}
                                                <span className="block t-meta">{g.where || '—'} · {[...g.people].join(', ')}</span>
                                            </span>
                                            <span className="text-sm sm:text-right tabular-nums"><strong>{g.count}×</strong> <span className="text-stone-400">· {ago(g.last)}</span></span>
                                        </div>
                                    ))}
                                    {slow.length > 0 && (
                                        <div className="py-2.5 text-sm text-amber-800">
                                            {slow.length} slow load{slow.length > 1 ? 's' : ''} (over 4 s): {[...new Set(slow.map(s => featureOf(s.target)))].join(', ')}.
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>

                        {/* What they said */}
                        {feedback.length > 0 && (
                            <section className={card}>
                                <h2 className="t-label mb-3">What they wrote to you</h2>
                                <ul className="space-y-3">
                                    {feedback.map((f, i) => (
                                        <li key={i} className="rounded-2xl bg-stone-50 border border-stone-100 p-3">
                                            <p className="text-sm text-stone-900 whitespace-pre-line">« {f.message} »</p>
                                            <p className="t-meta mt-1">{nameOf(f.staff_id, f.author_name)} · {when(f.created_at)}{f.page ? ` · ${pageLabel(f.page.replace(/^https?:\/\/[^/]+/, '').split('?')[0])}` : ''}</p>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {/* Visits, step by step */}
                        <section className={card}>
                            <h2 className="t-label mb-1">Latest visits, step by step</h2>
                            <p className="t-meta mb-3">Every page opened (and for how long), every action and every error, in order. A visit ends after 30 min of nothing.</p>
                            {visits.length === 0 ? <p className="text-sm text-stone-500">No visits.</p> : (
                                <div className="space-y-3">
                                    {visits.slice(0, 12).map((v, i) => (
                                        <details key={i} open={i < 2} className="rounded-2xl border border-stone-200 overflow-hidden">
                                            <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 hover:bg-stone-50">
                                                <span className="w-2 h-2 rounded-full" style={{ background: colorOf(v.key) }} />
                                                <span className="font-semibold text-stone-900">{v.who}</span>
                                                <span className="text-sm text-stone-600">{when(v.start)}</span>
                                                <span className="t-meta">{v.device === 'phone' ? 'phone' : 'computer'} · {v.steps.filter(s => s.kind === 'page').length} pages · {fmtMin(v.seconds)}</span>
                                                {v.steps.some(s => s.kind === 'error') && <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-red-50 text-red-700 border border-red-200">error</span>}
                                            </summary>
                                            <ol className="px-4 pb-3 space-y-1">
                                                {v.steps.map((s, j) => (
                                                    <li key={j} className="flex items-baseline gap-2.5 text-sm">
                                                        <span className="t-meta tabular-nums w-11 shrink-0">{clock(s.at)}</span>
                                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${stepDot[s.kind]}`} />
                                                        <span className={stepTone[s.kind]}>{s.text}</span>
                                                        {s.detail && <span className="t-meta">· {s.detail}</span>}
                                                    </li>
                                                ))}
                                            </ol>
                                        </details>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* What they do + usual paths */}
                        <section className="grid lg:grid-cols-2 gap-4">
                            <div className={card}>
                                <h2 className="t-label mb-1">What they actually do</h2>
                                <p className="t-meta mb-3">Actions (save, send, accept…) by part of the app.</p>
                                {features.length === 0 ? <p className="text-sm text-stone-500">{eventsMissing ? 'Run migration 019.' : 'No actions yet.'}</p> : (
                                    <div className="divide-y divide-stone-100">
                                        {features.map(([f, g]) => (
                                            <div key={f} className="py-2">
                                                <p className="flex justify-between gap-3 text-sm"><span className="font-semibold text-stone-900">{f}</span><span className="tabular-nums"><strong>{g.count}</strong> <span className="text-stone-400">· {ago(g.last)}</span></span></p>
                                                <p className="t-meta">{[...g.by.entries()].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a} ${n}×`).join(' · ')} · {fmtMin(g.ms / g.count / 1000)} avg</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className={card}>
                                <h2 className="t-label mb-1">Usual paths</h2>
                                <p className="t-meta mb-3">Where they start, and which page they go to next: good candidates for a shortcut.</p>
                                {topFirst.length > 0 && <p className="text-sm mb-3"><span className="text-stone-500">They start on: </span>{topFirst.map(([p, n]) => `${p} (${n})`).join(' · ')}</p>}
                                {topFlows.length === 0 ? <p className="text-sm text-stone-500">Not enough visits yet.</p> : (
                                    <ul className="space-y-1.5">
                                        {topFlows.map(([f, n]) => <li key={f} className="flex justify-between gap-3 text-sm"><span className="text-stone-800">{f}</span><span className="tabular-nums font-semibold">{n}×</span></li>)}
                                    </ul>
                                )}
                            </div>
                        </section>

                        {/* Pages */}
                        <section className={card}>
                            <h2 className="t-label mb-1">Pages, most used first</h2>
                            <p className="t-meta mb-3">“Left fast”: closed within {BOUNCE_S} s (opened by mistake, or not what they were looking for).</p>
                            <div className="divide-y divide-stone-100">
                                {ranked.map(([page, p]) => (
                                    <div key={page} className="py-2.5 grid grid-cols-[1fr_auto] sm:grid-cols-[14rem_1fr_auto] gap-x-4 gap-y-1 items-center">
                                        <span className="font-semibold text-stone-900 truncate">{pageLabel(page)}</span>
                                        <span className="hidden sm:flex h-3 rounded-full overflow-hidden bg-stone-100" title={Object.entries(p.by).map(([k, n]) => `${everyone.get(k) || '—'}: ${n}`).join(' · ')}>
                                            {shown.map(([k]) => p.by[k] ? <span key={k} style={{ width: `${(p.by[k] / maxViews) * 100}%`, background: colorOf(k) }} /> : null)}
                                        </span>
                                        <span className="text-sm text-right tabular-nums">
                                            <strong>{p.views}</strong> <span className="text-stone-400">· {p.timed ? fmtMin(p.seconds / p.timed) : '—'} avg</span>
                                            {p.bounces > 0 && <span className={p.bounces / Math.max(1, p.timed) >= 0.4 ? 'text-amber-700' : 'text-stone-400'}> · {Math.round((p.bounces / Math.max(1, p.timed)) * 100)} % left fast</span>}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="grid lg:grid-cols-2 gap-4">
                            <div className={card}>
                                <h2 className="t-label mb-3">By day</h2>
                                <div className="flex items-end gap-1 h-36">
                                    {perDay.map(x => (
                                        <div key={x.k} className="flex-1 h-full flex flex-col-reverse" title={`${shortDay(x.k)} · ${x.by.reduce((a, b) => a + b, 0)} pages`}>
                                            {x.by.map((n, i) => n ? <span key={i} style={{ height: `${(n / maxDay) * 100}%`, background: colorOf(shown[i][0]) }} className="w-full" /> : null)}
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-between t-meta mt-1"><span>{shortDay(dayKeys[0])}</span><span>today</span></div>
                            </div>
                            <div className={card}>
                                <h2 className="t-label mb-3">By hour of day (Paris time)</h2>
                                <div className="flex items-end gap-1 h-36">
                                    {perHour.map((n, h) => <span key={h} title={`${h}:00 · ${n}`} className="flex-1 rounded-t bg-[#E1567A]/80" style={{ height: `${(n / maxHour) * 100}%`, minHeight: n ? 2 : 0 }} />)}
                                </div>
                                <div className="flex justify-between t-meta mt-1"><span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
                            </div>
                        </section>

                        <section className={card}>
                            <h2 className="t-label mb-2">Never opened · {periodLabel.toLowerCase()}</h2>
                            {never.length ? (
                                <div className="flex flex-wrap gap-2">{never.map(n => <span key={n.page} className="rounded-full bg-stone-100 text-stone-600 px-3 py-1 text-sm">{n.label}</span>)}</div>
                            ) : <p className="text-sm text-stone-500">Every menu page has been used.</p>}
                        </section>
                    </>
                )}

                {/* Export: the raw rows, for analysis elsewhere */}
                <section className={card}>
                    <h2 className="t-label mb-1">Export the data</h2>
                    <p className="t-meta mb-3">
                        Raw rows for the current filter ({periodLabel.toLowerCase()}, {scope === 'team' ? (me ? 'everyone' : teamLabel) : everyone.get(scope)}{me ? ', including you' : ''}).
                        Every row has <code>person</code> and <code>is_developer</code>; times are UTC. Recording never stops and nothing is deleted.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <a href={exportHref('all', 'json')} className="h-9 px-4 rounded-full text-sm font-semibold flex items-center bg-stone-900 text-white hover:bg-stone-800">Everything (JSON)</a>
                        <a href={exportHref('views', 'csv')} className={chip(false) + ' h-9 text-sm'}>Page views (CSV)</a>
                        <a href={exportHref('events', 'csv')} className={chip(false) + ' h-9 text-sm'}>Actions &amp; errors (CSV)</a>
                        <a href={exportHref('feedback', 'csv')} className={chip(false) + ' h-9 text-sm'}>Feedback (CSV)</a>
                    </div>
                </section>
            </div>
        </div>
    );
}
