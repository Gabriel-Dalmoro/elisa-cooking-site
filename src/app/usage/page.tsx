import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NAV_GROUPS } from '@/lib/adminNav';
import { listViews, pageLabel, type View } from '@/lib/usage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Usage de l’admin', robots: { index: false, follow: false } };

/**
 * Gabriel's view of how the team uses the admin: /usage?key=USAGE_VIEW_KEY (&days=7|30|90).
 * Which pages are opened, by whom, how often, when, for how long — and which are never opened.
 */
const fmtMin = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.', ',')} h`);
const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const hourOf = (iso: string) => Number(new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
const shortDay = (key: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`));
const ago = (iso: string) => {
    const h = (Date.now() - Date.parse(iso)) / 3600000;
    return h < 1 ? 'il y a moins d’une heure' : h < 24 ? `il y a ${Math.round(h)} h` : `il y a ${Math.round(h / 24)} j`;
};
const COLORS = ['#E1567A', '#0EA5E9', '#F59E0B', '#10B981', '#8B5CF6'];

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ key?: string; days?: string }> }) {
    const { key, days: d } = await searchParams;
    const secret = process.env.USAGE_VIEW_KEY;
    if (!secret || key !== secret) notFound();
    const days = [7, 30, 90].includes(Number(d)) ? Number(d) : 30;

    let views: View[] = [];
    let problem: string | null = null;
    try { views = await listViews(days); } catch (e) { problem = e instanceof Error ? e.message : 'Lecture impossible'; }

    const people = [...new Set(views.map(v => v.staff_name || '—'))];
    const color = (p: string) => COLORS[people.indexOf(p) % COLORS.length];

    // Per page
    const pages = new Map<string, { views: number; seconds: number; timed: number; last: string; by: Record<string, number>; phone: number }>();
    for (const v of views) {
        const p = pages.get(v.page) || { views: 0, seconds: 0, timed: 0, last: v.started_at, by: {}, phone: 0 };
        p.views++;
        if (v.seconds != null) { p.seconds += v.seconds; p.timed++; }
        if (v.started_at > p.last) p.last = v.started_at;
        const who = v.staff_name || '—';
        p.by[who] = (p.by[who] || 0) + 1;
        if (v.device === 'phone') p.phone++;
        pages.set(v.page, p);
    }
    const ranked = [...pages.entries()].sort((a, b) => b[1].views - a[1].views);
    const maxViews = ranked[0]?.[1].views || 1;

    // Per person
    const persons = people.map(p => {
        const mine = views.filter(v => (v.staff_name || '—') === p);
        return {
            name: p, role: mine[0]?.role || '', views: mine.length,
            days: new Set(mine.map(v => dayKey(v.started_at))).size,
            seconds: mine.reduce((s, v) => s + (v.seconds || 0), 0),
            last: mine[0]?.started_at || '',
            phone: Math.round((mine.filter(v => v.device === 'phone').length / Math.max(1, mine.length)) * 100)
        };
    });

    // Never opened (pages of the menu)
    const menuPages = NAV_GROUPS.flatMap(g => g.items).map(i => ({ page: i.href.split('?')[0], label: i.label }));
    const never = menuPages.filter(m => !pages.has(m.page));

    // By day and by hour
    const dayKeys = Array.from({ length: Math.min(days, 30) }, (_, i) => dayKey(new Date(Date.now() - (Math.min(days, 30) - 1 - i) * 86400000).toISOString()));
    const perDay = dayKeys.map(k => ({ k, by: people.map(p => views.filter(v => dayKey(v.started_at) === k && (v.staff_name || '—') === p).length) }));
    const maxDay = Math.max(1, ...perDay.map(x => x.by.reduce((a, b) => a + b, 0)));
    const perHour = Array.from({ length: 24 }, (_, h) => views.filter(v => hourOf(v.started_at) === h).length);
    const maxHour = Math.max(1, ...perHour);

    const card = 'rounded-3xl border border-stone-200 bg-white p-5 sm:p-6';
    return (
        <main className="min-h-screen bg-[#FAFAF9] text-stone-800 font-sans py-10 px-4">
            <div className="max-w-5xl mx-auto space-y-6">
                <header className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 pb-5">
                    <div>
                        <p className="t-label text-[#E1567A]">Elisa Batch Cooking · privé</p>
                        <h1 className="t-page-title">Usage de l’admin</h1>
                        <p className="text-sm text-stone-500">{views.length} pages ouvertes en {days} jours · site en ligne seulement</p>
                    </div>
                    <nav className="flex gap-1 p-1 rounded-full bg-stone-100">
                        {[7, 30, 90].map(n => (
                            <a key={n} href={`/usage?key=${encodeURIComponent(key!)}&days=${n}`} className={`h-8 px-4 rounded-full text-xs font-semibold flex items-center ${n === days ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500'}`}>{n} jours</a>
                        ))}
                    </nav>
                </header>

                {problem && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">{problem}</div>}
                {!problem && views.length === 0 && <div className={card}><p className="text-stone-600">Rien encore. Les visites d’Elisa et des chefs apparaîtront ici dès qu’ils utiliseront le site en ligne.</p></div>}

                {views.length > 0 && (
                    <>
                        <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {persons.map(p => (
                                <div key={p.name} className={card}>
                                    <p className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: color(p.name) }} /><span className="font-serif font-semibold text-xl text-stone-900">{p.name}</span><span className="t-meta">{p.role === 'owner' ? 'Administration' : 'Chef'}</span></p>
                                    <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                                        <dt className="text-stone-500">Pages ouvertes</dt><dd className="font-semibold text-right">{p.views}</dd>
                                        <dt className="text-stone-500">Jours actifs</dt><dd className="font-semibold text-right">{p.days} / {days}</dd>
                                        <dt className="text-stone-500">Temps passé</dt><dd className="font-semibold text-right">{fmtMin(p.seconds)}</dd>
                                        <dt className="text-stone-500">Sur téléphone</dt><dd className="font-semibold text-right">{p.phone} %</dd>
                                        <dt className="text-stone-500">Dernière visite</dt><dd className="font-semibold text-right">{p.last ? ago(p.last) : '—'}</dd>
                                    </dl>
                                </div>
                            ))}
                        </section>

                        <section className={card}>
                            <h2 className="t-label mb-3">Pages, de la plus utilisée à la moins utilisée</h2>
                            <div className="divide-y divide-stone-100">
                                {ranked.map(([page, p]) => (
                                    <div key={page} className="py-2.5 grid grid-cols-[1fr_auto] sm:grid-cols-[14rem_1fr_auto] gap-x-4 gap-y-1 items-center">
                                        <span className="font-semibold text-stone-900 truncate">{pageLabel(page)}</span>
                                        <span className="hidden sm:flex h-3 rounded-full overflow-hidden bg-stone-100" title={Object.entries(p.by).map(([w, n]) => `${w} : ${n}`).join(' · ')}>
                                            {people.map(w => p.by[w] ? <span key={w} style={{ width: `${(p.by[w] / maxViews) * 100}%`, background: color(w) }} /> : null)}
                                        </span>
                                        <span className="text-sm text-right tabular-nums"><strong>{p.views}</strong> <span className="text-stone-400">· {p.timed ? fmtMin(p.seconds / p.timed) : '—'} en moyenne · {ago(p.last)}</span></span>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="grid lg:grid-cols-2 gap-4">
                            <div className={card}>
                                <h2 className="t-label mb-3">Par jour</h2>
                                <div className="flex items-end gap-1 h-36">
                                    {perDay.map(x => (
                                        <div key={x.k} className="flex-1 flex flex-col-reverse" title={`${shortDay(x.k)} : ${x.by.reduce((a, b) => a + b, 0)} pages`} style={{ height: '100%' }}>
                                            {x.by.map((n, i) => n ? <span key={i} style={{ height: `${(n / maxDay) * 100}%`, background: COLORS[i % COLORS.length] }} className="w-full first:rounded-b" /> : null)}
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-between t-meta mt-1"><span>{shortDay(dayKeys[0])}</span><span>aujourd’hui</span></div>
                            </div>
                            <div className={card}>
                                <h2 className="t-label mb-3">Par heure de la journée</h2>
                                <div className="flex items-end gap-1 h-36">
                                    {perHour.map((n, h) => <span key={h} title={`${h} h : ${n}`} className="flex-1 rounded-t bg-[#E1567A]/80" style={{ height: `${(n / maxHour) * 100}%`, minHeight: n ? 2 : 0 }} />)}
                                </div>
                                <div className="flex justify-between t-meta mt-1"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
                            </div>
                        </section>

                        <section className={card}>
                            <h2 className="t-label mb-2">Jamais ouvertes en {days} jours</h2>
                            {never.length ? (
                                <div className="flex flex-wrap gap-2">{never.map(n => <span key={n.page} className="rounded-full bg-stone-100 text-stone-600 px-3 py-1 text-sm">{n.label}</span>)}</div>
                            ) : <p className="text-sm text-stone-500">Toutes les pages du menu ont servi.</p>}
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}
