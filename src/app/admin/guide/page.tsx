'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CopyPlus, ExternalLink, Lightbulb, Loader2, Pencil, Plus, Snowflake, X } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';

type Kind = 'viande' | 'vegetarien' | 'poisson' | 'vegan' | 'autre';
interface Method { label: string; text: string }
interface Dish {
    name: string; kind: Kind; fridgeText: string | null; freezable: boolean | null; freezeText: string | null;
    warning: string | null; methods: Method[]; source: 'card' | 'inherited' | 'template'; updatedAt: string | null;
    versionOf: string | null; versionLabel: string | null;
}
interface Tip { title: string; text: string }
interface Data {
    weekStart: string; weekLabel: string; prevWeek: string; nextWeek: string;
    week: { greeting: string; tips: Tip[]; saved: boolean }; closing: string; dishes: Dish[];
}
type Put = (body: object, ok: string) => Promise<boolean>;

const KIND_LABEL: Record<Kind, string> = { viande: 'Viande', vegetarien: 'Végétarien', poisson: 'Poisson', vegan: 'Végan', autre: 'Autre' };
const area = 'w-full rounded-xl border border-stone-300 p-3 text-[15px] leading-relaxed focus:outline-none focus:border-[#E1567A] focus:ring-2 focus:ring-[#E1567A]/20 bg-white';

// The ways to reheat, in plain words (the first one is the recommended one)
const WAYS = ['Four', 'Poêle / Casserole', 'Micro-ondes', 'Vapeur', 'À déguster froid'];
const WAY_TEXT: Record<string, string> = {
    'Four': '10 à 12 min à 150 °C, couvert d’un papier cuisson.',
    'Poêle / Casserole': 'À feu doux 5 à 6 min, à couvert, avec un filet d’eau.',
    'Micro-ondes': '2 à 3 min à 750W sous couvercle, en mélangeant à mi-parcours.',
    'Vapeur': '5 à 8 min à la vapeur douce.',
    'À déguster froid': 'Ne pas réchauffer : sortir du frigo 10 min avant de servir.'
};
const FRIDGE_CHOICES = ['2 jours', '3 jours', '3 à 4 jours', '4 jours', '5 jours'];
const FRESH = 'Frais recommandé';

const wayOf = (label: string) => label.replace(/\s*\(recommandé\)\s*$/i, '').trim();
const labelFor = (way: string, i: number) => (i === 0 && way !== 'À déguster froid' ? `${way} (Recommandé)` : way);

/** A dish's card as it will read in the guide. */
function Preview({ d }: { d: Dish }) {
    const freeze = d.freezable === true ? `Congélable${d.freezeText ? ` (${d.freezeText})` : ''}` : d.freezable === false ? `Ne se congèle pas${d.freezeText ? ` (${d.freezeText})` : ''}` : null;
    return (
        <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {d.fridgeText && <span className="rounded-full bg-stone-100 text-stone-700 px-2.5 py-1">Frigo : {d.fridgeText}</span>}
                {freeze && <span className={`rounded-full px-2.5 py-1 flex items-center gap-1 ${d.freezable ? 'bg-blue-50 text-blue-800' : 'bg-amber-50 text-amber-800'}`}><Snowflake className="w-3 h-3" />{freeze}</span>}
                {d.warning && <span className="rounded-full bg-amber-50 text-amber-800 px-2.5 py-1">{d.warning}</span>}
            </p>
            {d.methods.map((m, i) => (
                <p key={i} className={`text-sm rounded-xl px-3 py-2 ${i === 0 ? 'bg-rose-50 text-stone-800' : 'bg-stone-50 text-stone-700'}`}>
                    {m.label && <strong>{m.label} : </strong>}{m.text}
                </p>
            ))}
        </div>
    );
}

/** The simple editor: choices first, a few words only where needed. */
function Editor({ dish, onSave, onCancel }: { dish: Dish; onSave: (d: Dish) => Promise<boolean>; onCancel: () => void }) {
    const [d, setD] = useState<Dish>(dish);
    const [busy, setBusy] = useState(false);
    const [otherFridge, setOtherFridge] = useState(Boolean(dish.fridgeText && !FRIDGE_CHOICES.includes(dish.fridgeText)));
    const ways = d.methods.map(m => wayOf(m.label));

    const setWay = (i: number, way: string) => setD({
        ...d,
        methods: d.methods.map((m, j) => (j === i ? { label: way, text: WAY_TEXT[way] || m.text } : m))
    });
    const addWay = () => {
        const next = WAYS.find(w => !ways.includes(w)) || 'Micro-ondes';
        setD({ ...d, methods: [...d.methods, { label: next, text: WAY_TEXT[next] || '' }] });
    };
    const save = async () => {
        setBusy(true);
        const methods = d.methods.filter(m => m.text.trim() || m.label.trim()).map((m, i) => ({ label: labelFor(wayOf(m.label), i), text: m.text.trim() }));
        await onSave({ ...d, methods });
        setBusy(false);
    };

    const chip = (on: boolean) => `h-10 px-4 rounded-full border text-sm font-semibold transition-colors ${on ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400'}`;

    return (
        <div className="space-y-5 pt-1">
            <div className="space-y-2">
                <p className="text-sm font-semibold text-stone-800">Combien de temps au frigo ?</p>
                <div className="flex flex-wrap gap-2">
                    {FRIDGE_CHOICES.map(c => (
                        <button key={c} type="button" onClick={() => { setOtherFridge(false); setD({ ...d, fridgeText: c }); }} className={chip(!otherFridge && d.fridgeText === c)}>{c}</button>
                    ))}
                    <button type="button" onClick={() => setOtherFridge(true)} className={chip(otherFridge)}>Autre</button>
                </div>
                {otherFridge && (
                    <input autoFocus value={d.fridgeText || ''} onChange={e => setD({ ...d, fridgeText: e.target.value })} placeholder="ex : 6 jours" className={`${area} h-11 py-0`} />
                )}
            </div>

            <div className="space-y-2">
                <p className="text-sm font-semibold text-stone-800">Ça se congèle ?</p>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setD({ ...d, freezable: true })} className={chip(d.freezable === true)}>Oui</button>
                    <button type="button" onClick={() => setD({ ...d, freezable: false })} className={chip(d.freezable === false)}>Non</button>
                </div>
                {d.freezable !== null && (
                    <input value={d.freezeText || ''} onChange={e => setD({ ...d, freezeText: e.target.value })}
                        placeholder={d.freezable ? 'Précision si besoin : jusqu’à 2 mois' : 'Pourquoi, si besoin : la sauce tranche'}
                        className={`${area} h-11 py-0`} />
                )}
            </div>

            <div className="space-y-2">
                <p className="text-sm font-semibold text-stone-800">Comment le réchauffer ?</p>
                {d.methods.map((m, i) => (
                    <div key={i} className={`rounded-2xl border p-3 space-y-2 ${i === 0 ? 'border-rose-200 bg-rose-50/50' : 'border-stone-200 bg-stone-50/60'}`}>
                        <div className="flex items-center gap-2">
                            <select value={wayOf(m.label)} onChange={e => setWay(i, e.target.value)} className="h-10 flex-1 min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold">
                                {[...new Set([...WAYS, wayOf(m.label)])].filter(Boolean).map(w => <option key={w} value={w}>{w}</option>)}
                            </select>
                            {i === 0 && ways[0] !== 'À déguster froid' && <span className="text-[11px] font-bold uppercase tracking-wide text-[#E1567A]">Conseillé</span>}
                            {d.methods.length > 1 && (
                                <button type="button" aria-label="Retirer" onClick={() => setD({ ...d, methods: d.methods.filter((_, j) => j !== i) })} className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-white flex items-center justify-center"><X className="w-4 h-4" /></button>
                            )}
                        </div>
                        <textarea value={m.text} onChange={e => setD({ ...d, methods: d.methods.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} rows={2} className={area} />
                    </div>
                ))}
                {d.methods.length < 3 && (
                    <button type="button" onClick={addWay} className="h-10 px-4 rounded-full border border-dashed border-stone-300 text-sm font-semibold text-stone-600 flex items-center gap-1.5 hover:border-[#E1567A]"><Plus className="w-4 h-4" /> Une autre façon</button>
                )}
            </div>

            <label className="flex items-center gap-3 text-sm font-semibold text-stone-800 cursor-pointer">
                <input type="checkbox" checked={Boolean(d.warning)} onChange={e => setD({ ...d, warning: e.target.checked ? dish.warning || FRESH : null })} className="w-5 h-5 accent-[#E1567A]" />
                Meilleur frais (à manger en premier)
            </label>

            <div className="flex items-center gap-3 pt-1">
                <button type="button" disabled={busy} onClick={save} className="h-11 px-6 rounded-full bg-[#E1567A] hover:bg-[#c94567] text-white text-[15px] font-semibold flex items-center gap-2">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer
                </button>
                <button type="button" onClick={onCancel} className="text-sm font-semibold text-stone-500 px-2">Annuler</button>
            </div>
            <p className="text-xs text-stone-500">Gardé pour ce plat : il revient tout seul chaque fois que le plat est au menu.</p>
        </div>
    );
}

function DishTitle({ d }: { d: Dish }) {
    return (
        <div className="min-w-0">
            <p className="font-serif font-semibold text-[17px] text-stone-900 leading-snug">{d.name}</p>
            <p className="text-xs text-stone-500 mt-0.5">
                {KIND_LABEL[d.kind]}
                {d.versionOf && <> · version {d.versionLabel ? <strong className="text-stone-700">{d.versionLabel.toLowerCase()}</strong> : 'modifiée'} de « {d.versionOf} »</>}
            </p>
        </div>
    );
}

/** A dish still on the template: look, then one tap. */
function ToCheckCard({ dish, onSave }: { dish: Dish; onSave: (d: Dish) => Promise<boolean> }) {
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const save = async (d: Dish) => { const ok = await onSave(d); if (ok) setEditing(false); return ok; };
    return (
        <div className="rounded-3xl border-2 border-amber-300 bg-white p-4 sm:p-5 space-y-3">
            <DishTitle d={dish} />
            {editing ? (
                <Editor dish={dish} onSave={save} onCancel={() => setEditing(false)} />
            ) : (
                <>
                    <Preview d={dish} />
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onSave(dish); setBusy(false); }} className="h-11 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[15px] font-semibold flex items-center gap-2">
                            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} C’est bon
                        </button>
                        <button type="button" onClick={() => setEditing(true)} className="h-11 px-5 rounded-full border border-stone-300 bg-white text-[15px] font-semibold text-stone-700 flex items-center gap-2 hover:border-stone-400">
                            <Pencil className="w-4 h-4" /> Changer
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}

/** A dish already done: one line, opens to look or change. */
function ReadyRow({ dish, onSave }: { dish: Dish; onSave: (d: Dish) => Promise<boolean> }) {
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    const save = async (d: Dish) => { const ok = await onSave(d); if (ok) { setEditing(false); setOpen(false); } return ok; };
    return (
        <div className="rounded-2xl border border-stone-200 bg-white">
            <button type="button" onClick={() => { setOpen(o => !o); setEditing(false); }} className="w-full text-left flex items-center gap-3 p-3.5">
                <span className="w-7 h-7 shrink-0 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center"><Check className="w-4 h-4" /></span>
                <span className="flex-1 min-w-0"><DishTitle d={dish} /></span>
                <ChevronDown className={`w-5 h-5 text-stone-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="px-4 pb-4 space-y-3">
                    {dish.source === 'inherited' && (
                        <p className="text-xs text-stone-600 bg-stone-50 rounded-xl px-3 py-2">Même guide que « {dish.versionOf} ». Changez-le si cette version se garde ou se réchauffe autrement.</p>
                    )}
                    {editing ? (
                        <Editor dish={dish} onSave={save} onCancel={() => setEditing(false)} />
                    ) : (
                        <>
                            <Preview d={dish} />
                            <button type="button" onClick={() => setEditing(true)} className="h-10 px-4 rounded-full border border-stone-300 text-sm font-semibold text-stone-700 flex items-center gap-2 hover:border-stone-400">
                                <Pencil className="w-4 h-4" /> {dish.source === 'inherited' ? 'Écrire un guide pour cette version' : 'Changer'}
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// « Titre : texte » ⇄ one box per tip (the title stays bold in the PDF)
const tipToText = (t: Tip) => (t.title ? `${t.title} : ${t.text}` : t.text);
function textToTip(v: string): Tip {
    const m = v.match(/^([^:\n]{2,50}?)\s:\s([\s\S]+)$/);
    return m ? { title: m[1].trim(), text: m[2].trim() } : { title: '', text: v.trim() };
}

/** « Le Conseil de la Cheffe »: optional, closed until she wants it. */
function WeekNote({ data, put, notify, onSaved }: { data: Data; put: Put; notify: (m: string) => void; onSaved: () => void }) {
    const hasNote = data.week.saved && data.week.tips.length > 0;
    const [open, setOpen] = useState(false);
    const [greeting, setGreeting] = useState(data.week.greeting);
    const [tips, setTips] = useState<string[]>(data.week.tips.map(tipToText));
    const [closing, setClosing] = useState(data.closing);
    const [showClosing, setShowClosing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [copying, setCopying] = useState(false);

    const reset = useCallback(() => {
        setGreeting(data.week.greeting);
        setTips(data.week.tips.map(tipToText));
        setClosing(data.closing);
        setOpen(false);
        setShowClosing(false);
    }, [data]);
    useEffect(reset, [reset]);

    const copyLastWeek = async () => {
        setCopying(true);
        try {
            const res = await fetch(`/api/admin/guide?week=${data.prevWeek}`, { cache: 'no-store' });
            const prev = await res.json();
            if (!res.ok || !prev.week?.tips?.length) {
                notify('Pas de conseil la semaine dernière : écrivez-en un nouveau.');
                setTips(['']);
            } else {
                setGreeting(prev.week.greeting);
                setTips((prev.week.tips as Tip[]).map(tipToText));
            }
            setOpen(true);
        } finally {
            setCopying(false);
        }
    };

    const save = async () => {
        setBusy(true);
        const ok = await put({ weekStart: data.weekStart, week: { greeting, tips: tips.filter(t => t.trim()).map(textToTip) } }, 'Conseil de la semaine enregistré');
        if (ok && closing !== data.closing) await put({ closing }, 'Mot de la fin enregistré');
        setBusy(false);
        if (ok) onSaved();
    };

    return (
        <section className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                <div className="flex-1">
                    <p className="font-serif font-semibold text-lg text-emerald-900">Votre conseil de la semaine</p>
                    <p className="text-sm text-emerald-900/70">{hasNote ? `${data.week.tips.length} conseil${data.week.tips.length > 1 ? 's' : ''} en haut du guide.` : 'Facultatif : quelques mots en haut du guide.'}</p>
                </div>
            </div>

            {!open ? (
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { if (!tips.length) setTips(['']); setOpen(true); }} className="h-11 px-5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[15px] font-semibold flex items-center gap-2">
                        <Pencil className="w-4 h-4" /> {hasNote ? 'Modifier' : 'Écrire un conseil'}
                    </button>
                    {!hasNote && (
                        <button type="button" disabled={copying} onClick={copyLastWeek} className="h-11 px-5 rounded-full border border-emerald-300 bg-white text-[15px] font-semibold text-emerald-800 flex items-center gap-2">
                            {copying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CopyPlus className="w-4 h-4" />} Reprendre celui de la semaine dernière
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-3">
                    <label className="block space-y-1">
                        <span className="text-sm font-semibold text-stone-800">Bonjour</span>
                        <textarea value={greeting} onChange={e => setGreeting(e.target.value)} rows={2} className={area} />
                    </label>
                    {tips.map((t, i) => (
                        <div key={i} className="flex gap-2 items-start">
                            <textarea value={t} onChange={e => setTips(tips.map((x, j) => (j === i ? e.target.value : x)))} rows={2}
                                placeholder="Douceur pour les poissons : passez-les au four doux (140–150 °C)…" className={area} />
                            <button type="button" aria-label="Retirer ce conseil" onClick={() => setTips(tips.filter((_, j) => j !== i))} className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-white flex items-center justify-center"><X className="w-4 h-4" /></button>
                        </div>
                    ))}
                    {tips.length < 5 && (
                        <button type="button" onClick={() => setTips([...tips, ''])} className="h-10 px-4 rounded-full border border-dashed border-emerald-300 text-sm font-semibold text-emerald-800 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Un autre conseil</button>
                    )}

                    {showClosing ? (
                        <label className="block space-y-1">
                            <span className="text-sm font-semibold text-stone-800">Le mot de la fin <span className="font-normal text-stone-500">(le même chaque semaine)</span></span>
                            <textarea value={closing} onChange={e => setClosing(e.target.value)} rows={2} className={area} />
                        </label>
                    ) : (
                        <button type="button" onClick={() => setShowClosing(true)} className="block text-sm font-semibold text-emerald-800 underline underline-offset-2">Changer le mot de la fin</button>
                    )}

                    <div className="flex items-center gap-3">
                        <button type="button" disabled={busy} onClick={save} className="h-11 px-6 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[15px] font-semibold flex items-center gap-2">
                            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer
                        </button>
                        <button type="button" onClick={reset} className="text-sm font-semibold text-stone-500 px-2">Annuler</button>
                    </div>
                </div>
            )}
        </section>
    );
}

/**
 * Guide de réchauffage (Elisa only). What needs her comes first: the dishes still on the template of
 * their kind (look, then « C'est bon »). Dishes already written come back by themselves; a modified
 * dish (diet version) uses the original's guide until she writes its own.
 * Each client receives the guide of their own dishes with their refund.
 */
function GuidePage() {
    const params = useSearchParams();
    const [week, setWeek] = useState<string | null>(params.get('week'));
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { showToast, toastElement } = useToast();

    const load = useCallback(async (w: string | null) => {
        try {
            const res = await fetch(`/api/admin/guide${w ? `?week=${w}` : ''}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(week); }, [load, week]);

    const put: Put = async (body, ok) => {
        const res = await fetch('/api/admin/guide', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) { showToast(d.error || 'Enregistrement impossible', 'error'); return false; }
        showToast(ok, 'check');
        return true;
    };
    const saveDish = async (d: Dish) => {
        const ok = await put({ dish: { name: d.name, card: { methods: d.methods, fridgeText: d.fridgeText, freezable: d.freezable, freezeText: d.freezeText, warning: d.warning } } }, `« ${d.name} » est prêt`);
        if (ok) await load(data?.weekStart || week);
        return ok;
    };

    const toCheck = data?.dishes.filter(d => d.source === 'template') || [];
    const ready = data?.dishes.filter(d => d.source !== 'template') || [];
    const total = data?.dishes.length || 0;
    const pct = total ? Math.round((ready.length / total) * 100) : 0;

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-10">
            <AdminPageHeader title="Guide de réchauffage"
                actionElement={data && total > 0 && (
                    <a href={`/api/admin/guide/pdf?week=${data.weekStart}`} target="_blank" rel="noreferrer" className="h-10 px-4 rounded-full bg-white border border-stone-300 text-sm font-semibold text-stone-700 flex items-center gap-1.5 hover:border-stone-400">
                        <ExternalLink className="w-4 h-4" /> Voir le PDF
                    </a>
                )} />
            <div className="max-w-2xl mx-auto px-4 space-y-5">
                {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">{error}</div>}
                {!data && !error && <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                {data && (
                    <>
                        <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-2">
                            <button type="button" aria-label="Semaine précédente" onClick={() => setWeek(data.prevWeek)} className="w-11 h-11 rounded-xl flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronLeft className="w-5 h-5" /></button>
                            <span className="font-serif font-semibold text-lg text-stone-900 text-center">{data.weekLabel}</span>
                            <button type="button" aria-label="Semaine suivante" onClick={() => setWeek(data.nextWeek)} className="w-11 h-11 rounded-xl flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronRight className="w-5 h-5" /></button>
                        </div>

                        {total === 0 ? (
                            <p className="text-center text-stone-500 py-8">Pas encore de menu pour cette semaine.</p>
                        ) : (
                            <>
                                {/* Where she stands, in one sentence */}
                                <div className={`rounded-3xl p-4 sm:p-5 border ${toCheck.length ? 'bg-white border-stone-200' : 'bg-emerald-50 border-emerald-200'}`}>
                                    <p className="text-[17px] font-semibold text-stone-900">
                                        {toCheck.length === 0
                                            ? 'Tout est prêt ✓'
                                            : toCheck.length === 1 ? 'Il reste 1 plat à vérifier' : `Il reste ${toCheck.length} plats à vérifier`}
                                    </p>
                                    <p className="text-sm text-stone-600 mt-0.5">
                                        {toCheck.length === 0
                                            ? 'Chaque client recevra le guide de ses plats avec son remboursement.'
                                            : 'Ce sont de nouveaux plats : un coup d’œil, puis « C’est bon ». Les autres reviennent tout seuls.'}
                                    </p>
                                    <div className="h-2 rounded-full bg-stone-100 mt-3 overflow-hidden">
                                        <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                                    </div>
                                    <p className="text-xs text-stone-500 mt-1.5">{ready.length} sur {total} prêts</p>
                                </div>

                                {toCheck.length > 0 && (
                                    <section className="space-y-3">
                                        <h2 className="text-sm font-bold uppercase tracking-wider text-amber-700">À vérifier</h2>
                                        {toCheck.map(d => <ToCheckCard key={`${d.versionOf || ""}|${d.name}`} dish={d} onSave={saveDish} />)}
                                    </section>
                                )}

                                {ready.length > 0 && (
                                    <section className="space-y-2">
                                        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500">Prêts</h2>
                                        {ready.map(d => <ReadyRow key={`${d.versionOf || ""}|${d.name}`} dish={d} onSave={saveDish} />)}
                                    </section>
                                )}

                                <WeekNote data={data} put={put} notify={m => showToast(m, 'error')} onSaved={() => load(data.weekStart)} />
                            </>
                        )}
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
