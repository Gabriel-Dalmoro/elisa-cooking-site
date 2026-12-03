'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, ExternalLink, Lightbulb, Loader2, Pencil, Plus, Snowflake, X } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';

type Kind = 'viande' | 'vegetarien' | 'poisson' | 'vegan' | 'autre';
interface Method { label: string; text: string }
interface Dish {
    name: string; kind: Kind; fridgeText: string | null; freezable: boolean | null; freezeText: string | null;
    warning: string | null; methods: Method[]; source: 'card' | 'template'; updatedAt: string | null;
}
interface Tip { title: string; text: string }
interface Data {
    weekStart: string; weekLabel: string; prevWeek: string; nextWeek: string;
    week: { greeting: string; tips: Tip[]; saved: boolean }; closing: string; dishes: Dish[];
}

const KINDS: Kind[] = ['viande', 'vegetarien', 'poisson', 'vegan', 'autre'];
const KIND_LABEL: Record<Kind, string> = { viande: 'Viande', vegetarien: 'Végétarien', poisson: 'Poisson', vegan: 'Végan', autre: 'Autres plats' };
const input = 'w-full h-10 rounded-xl border border-stone-200 px-3 text-sm focus:outline-none focus:border-[#E1567A] bg-white';
const area = 'w-full rounded-xl border border-stone-200 p-2.5 text-sm leading-relaxed focus:outline-none focus:border-[#E1567A] bg-white';

/** One dish's card: shown as it will appear in the guide, editable in place. */
function DishCard({ dish, n, onSave }: { dish: Dish; n: number; onSave: (d: Dish) => Promise<boolean> }) {
    const [editing, setEditing] = useState(false);
    const [d, setD] = useState(dish);
    const [busy, setBusy] = useState(false);
    useEffect(() => setD(dish), [dish]);
    const save = async (value: Dish) => { setBusy(true); const ok = await onSave(value); setBusy(false); if (ok) setEditing(false); };
    const setMethod = (i: number, m: Partial<Method>) => setD({ ...d, methods: d.methods.map((x, j) => (j === i ? { ...x, ...m } : x)) });
    const freeze = d.freezable === true ? `Congélable${d.freezeText ? ` (${d.freezeText})` : ''}` : d.freezable === false ? `Non congélable${d.freezeText ? ` (${d.freezeText})` : ''}` : null;

    return (
        <div className={`rounded-2xl border bg-white p-4 space-y-2.5 ${dish.source === 'template' ? 'border-amber-300' : 'border-stone-200'}`}>
            <div className="flex items-start gap-3">
                <p className="flex-1 font-serif font-semibold text-[17px] text-stone-900 leading-snug"><span className="text-[#E1567A]">{n}.</span> {dish.name}</p>
                {dish.source === 'card'
                    ? <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 text-[11px] font-semibold"><Check className="w-3 h-3" /> Prêt</span>
                    : <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5 text-[11px] font-semibold"><AlertTriangle className="w-3 h-3" /> Modèle à vérifier</span>}
            </div>

            {!editing ? (
                <>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold uppercase tracking-wide">
                        {d.fridgeText && <span className="text-stone-600">DLC : {d.fridgeText} au frigo</span>}
                        {freeze && <span className={`flex items-center gap-1 ${d.freezable ? 'text-blue-700' : 'text-amber-700'}`}><Snowflake className="w-3 h-3" />{freeze}</span>}
                        {d.warning && <span className="text-amber-700">{d.warning}</span>}
                    </p>
                    <div className="space-y-1.5">
                        {d.methods.map((m, i) => (
                            <p key={i} className={`text-sm rounded-lg px-3 py-2 border-l-[3px] ${i === 0 ? 'bg-rose-50/70 border-[#E1567A]' : 'bg-stone-50 border-stone-300'}`}>
                                {m.label && <strong>{m.label} : </strong>}{m.text}
                            </p>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button type="button" onClick={() => setEditing(true)} className="h-8 px-3 rounded-full border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1.5 hover:border-stone-300"><Pencil className="w-3 h-3" /> Modifier</button>
                        {dish.source === 'template' && (
                            <button type="button" disabled={busy} onClick={() => save(d)} className="h-8 px-3 rounded-full bg-stone-900 text-white text-xs font-semibold flex items-center gap-1.5">
                                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} C’est bon, valider
                            </button>
                        )}
                    </div>
                </>
            ) : (
                <div className="space-y-3">
                    <div className="grid sm:grid-cols-3 gap-2">
                        <label className="space-y-1"><span className="text-xs font-semibold text-stone-600">DLC au frigo</span>
                            <input value={d.fridgeText || ''} onChange={e => setD({ ...d, fridgeText: e.target.value })} placeholder="3 jours, 3 à 4 jours…" className={input} /></label>
                        <label className="space-y-1"><span className="text-xs font-semibold text-stone-600">Congélation</span>
                            <select value={d.freezable === null ? '' : d.freezable ? 'oui' : 'non'} onChange={e => setD({ ...d, freezable: e.target.value === '' ? null : e.target.value === 'oui' })} className={input}>
                                <option value="">—</option><option value="oui">Congélable</option><option value="non">Non congélable</option>
                            </select></label>
                        <label className="space-y-1"><span className="text-xs font-semibold text-stone-600">Précision</span>
                            <input value={d.freezeText || ''} onChange={e => setD({ ...d, freezeText: e.target.value })} placeholder={d.freezable === false ? 'altération du labneh…' : 'jusqu’à 2 mois'} className={input} /></label>
                    </div>
                    <label className="block space-y-1"><span className="text-xs font-semibold text-stone-600">Mention (facultatif)</span>
                        <input value={d.warning || ''} onChange={e => setD({ ...d, warning: e.target.value })} placeholder="Frais recommandé" className={input} /></label>
                    <div className="space-y-2">
                        <span className="text-xs font-semibold text-stone-600">Comment le réchauffer</span>
                        {d.methods.map((m, i) => (
                            <div key={i} className="rounded-xl border border-stone-200 p-2 space-y-1.5 bg-stone-50/50">
                                <div className="flex gap-2">
                                    <input value={m.label} onChange={e => setMethod(i, { label: e.target.value })} placeholder="Four (Recommandé), Micro-ondes, Salade…" className={input} />
                                    <button type="button" aria-label="Retirer" onClick={() => setD({ ...d, methods: d.methods.filter((_, j) => j !== i) })} className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-white flex items-center justify-center"><X className="w-4 h-4" /></button>
                                </div>
                                <textarea value={m.text} onChange={e => setMethod(i, { text: e.target.value })} rows={2} placeholder="10 à 12 min à 150 °C sous papier cuisson…" className={area} />
                            </div>
                        ))}
                        {d.methods.length < 4 && (
                            <button type="button" onClick={() => setD({ ...d, methods: [...d.methods, { label: '', text: '' }] })} className="h-9 px-3 rounded-full border border-dashed border-stone-300 text-xs font-semibold text-stone-600 flex items-center gap-1.5 hover:border-[#E1567A]"><Plus className="w-3.5 h-3.5" /> Une autre façon</button>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" disabled={busy} onClick={() => save(d)} className="h-9 px-4 rounded-full bg-[#E1567A] text-white text-sm font-semibold flex items-center gap-1.5">
                            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Enregistrer
                        </button>
                        <button type="button" onClick={() => { setD(dish); setEditing(false); }} className="text-sm font-semibold text-stone-500">Annuler</button>
                    </div>
                    <p className="t-meta">Gardé pour ce plat : repris chaque fois qu’il revient au menu.</p>
                </div>
            )}
        </div>
    );
}

/**
 * Guide de réchauffage (Elisa only). Per week: « Le Conseil de la Cheffe » and the card of each dish
 * of the menu. A dish already written in an earlier week comes back ready; a new one starts from
 * the template of its kind, to check. The guide each client receives has only their dishes.
 */
function GuidePage() {
    const params = useSearchParams();
    const [week, setWeek] = useState<string | null>(params.get('week'));
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tips, setTips] = useState<Tip[]>([]);
    const [greeting, setGreeting] = useState('');
    const [closing, setClosing] = useState('');
    const [savingWeek, setSavingWeek] = useState(false);
    const { showToast, toastElement } = useToast();

    const load = useCallback(async (w: string | null) => {
        try {
            const res = await fetch(`/api/admin/guide${w ? `?week=${w}` : ''}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setGreeting(d.week.greeting);
            setTips(d.week.tips.length ? d.week.tips : [{ title: '', text: '' }]);
            setClosing(d.closing);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(week); }, [load, week]);

    const put = async (body: object, ok: string) => {
        const res = await fetch('/api/admin/guide', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) { showToast(d.error || 'Enregistrement impossible', 'error'); return false; }
        showToast(ok, 'check');
        return true;
    };
    const saveDish = async (d: Dish) => {
        const ok = await put({ dish: { name: d.name, card: { methods: d.methods, fridgeText: d.fridgeText, freezable: d.freezable, freezeText: d.freezeText, warning: d.warning } } }, `« ${d.name} » enregistré`);
        if (ok) await load(data?.weekStart || week);
        return ok;
    };
    const saveWeek = async () => {
        if (!data) return;
        setSavingWeek(true);
        await put({ weekStart: data.weekStart, week: { greeting, tips } }, 'Conseil de la semaine enregistré');
        setSavingWeek(false);
    };

    const ready = data?.dishes.filter(d => d.source === 'card').length || 0;
    let n = 0;

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-10">
            <AdminPageHeader title="Guide de réchauffage" meta={data ? `${ready} plat${ready > 1 ? 's' : ''} sur ${data.dishes.length} prêt${ready > 1 ? 's' : ''}` : undefined}
                actionElement={data && (
                    <a href={`/api/admin/guide/pdf?week=${data.weekStart}`} target="_blank" rel="noreferrer" className="h-9 px-4 rounded-full bg-white border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1.5 hover:border-stone-300">
                        <ExternalLink className="w-3.5 h-3.5" /> PDF de la semaine
                    </a>
                )} />
            <div className="max-w-3xl mx-auto px-4 space-y-6">
                {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">{error}</div>}
                {!data && !error && <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                {data && (
                    <>
                        <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-2">
                            <button type="button" aria-label="Semaine précédente" onClick={() => setWeek(data.prevWeek)} className="w-10 h-10 rounded-xl flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronLeft className="w-5 h-5" /></button>
                            <span className="font-serif font-semibold text-lg text-stone-900">{data.weekLabel}</span>
                            <button type="button" aria-label="Semaine suivante" onClick={() => setWeek(data.nextWeek)} className="w-10 h-10 rounded-xl flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronRight className="w-5 h-5" /></button>
                        </div>

                        <p className="text-sm text-stone-600">
                            Chaque client reçoit le guide de <strong>ses</strong> plats avec sa demande de remboursement. Un plat déjà écrit revient tout seul ; un nouveau part du modèle de sa catégorie : vérifiez-le puis validez.
                        </p>

                        {/* Le Conseil de la Cheffe */}
                        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                            <p className="flex items-center gap-2"><Lightbulb className="w-4 h-4 text-emerald-700" /><span className="t-label text-emerald-700">En direct de la cuisine</span><span className="font-serif font-semibold text-lg text-emerald-900">Le Conseil de la Cheffe</span></p>
                            <textarea value={greeting} onChange={e => setGreeting(e.target.value)} rows={2} className={area} />
                            {tips.map((t, i) => (
                                <div key={i} className="flex gap-2 items-start">
                                    <div className="flex-1 space-y-1.5">
                                        <input value={t.title} onChange={e => setTips(tips.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder="Douceur pour les poissons" className={`${input} font-semibold`} />
                                        <textarea value={t.text} onChange={e => setTips(tips.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} rows={2} placeholder="Passez le lieu noir au four doux (140–150 °C)…" className={area} />
                                    </div>
                                    <button type="button" aria-label="Retirer le conseil" onClick={() => setTips(tips.filter((_, j) => j !== i))} className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-white flex items-center justify-center"><X className="w-4 h-4" /></button>
                                </div>
                            ))}
                            <div className="flex flex-wrap items-center gap-2">
                                {tips.length < 5 && <button type="button" onClick={() => setTips([...tips, { title: '', text: '' }])} className="h-9 px-3 rounded-full border border-dashed border-emerald-300 text-xs font-semibold text-emerald-800 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Un conseil</button>}
                                <button type="button" disabled={savingWeek} onClick={saveWeek} className="h-9 px-4 rounded-full bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5">
                                    {savingWeek && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Enregistrer le conseil
                                </button>
                            </div>
                        </section>

                        {data.dishes.length === 0 && <p className="text-sm text-stone-500">Pas encore de menu pour cette semaine.</p>}
                        {KINDS.map(k => {
                            const list = data.dishes.filter(d => d.kind === k);
                            if (!list.length) return null;
                            return (
                                <section key={k} className="space-y-2.5">
                                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#E1567A] border-b border-rose-200 pb-1.5">{KIND_LABEL[k]}</h2>
                                    {list.map(d => <DishCard key={d.name} dish={d} n={++n} onSave={saveDish} />)}
                                </section>
                            );
                        })}

                        <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-2">
                            <span className="text-xs font-semibold text-stone-600">Le mot de la fin (toutes les semaines)</span>
                            <textarea value={closing} onChange={e => setClosing(e.target.value)} rows={2} className={area} />
                            <button type="button" onClick={() => put({ closing }, 'Mot de la fin enregistré')} className="h-9 px-4 rounded-full bg-stone-900 text-white text-xs font-semibold">Enregistrer</button>
                        </section>
                    </>
                )}
            </div>
            {toastElement}
        </div>
    );
}

export default function Page() {
    return <Suspense fallback={null}><GuidePage /></Suspense>;
}
