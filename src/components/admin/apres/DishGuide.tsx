'use client';

import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, CopyPlus, Loader2, Plus, X } from 'lucide-react';

/**
 * The reheating guide of one session, as the chef checks and edits it: one quiet list of the
 * client's dishes. A new dish (still on the template of its kind) says « À vérifier »: a look, then
 * « C'est bon ». A dish's card is kept and comes back every time the dish is on the menu, for every
 * client and every chef.
 */

type Kind = 'viande' | 'vegetarien' | 'poisson' | 'vegan' | 'autre';
export interface Method { label: string; text: string }
export interface Dish {
    name: string; kind: Kind; fridgeText: string | null; freezable: boolean | null; freezeText: string | null;
    warning: string | null; methods: Method[]; source: 'card' | 'inherited' | 'template'; updatedAt: string | null;
    versionOf: string | null; versionLabel: string | null;
}
export interface Tip { title: string; text: string }
export interface Note { greeting: string; tips: Tip[]; saved: boolean }

const field = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-[15px] leading-relaxed text-stone-800 focus:outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200';

// The ways to reheat, in plain words (the first one of a dish is the recommended one)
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

const wayOf = (label: string) => label.replace(/\s*\((recommandé|conseillé)\)\s*$/i, '').trim();
const recommended = (label: string, i: number) => i === 0 && /\((recommandé|conseillé)\)\s*$/i.test(label);
const labelFor = (way: string, i: number) => (i === 0 && way !== 'À déguster froid' ? `${way} (Recommandé)` : way);

function facts(d: Dish): string[] {
    const out: string[] = [];
    if (d.fridgeText) out.push(`${d.fridgeText} au frigo`);
    if (d.freezable === true) out.push(`Se congèle${d.freezeText ? ` (${d.freezeText})` : ''}`);
    if (d.freezable === false) out.push(`Ne se congèle pas${d.freezeText ? ` (${d.freezeText})` : ''}`);
    return out;
}

/** A dish as the client will read it. */
function Reading({ d }: { d: Dish }) {
    const f = facts(d);
    return (
        <div className="space-y-3">
            {(f.length > 0 || d.warning) && (
                <p className="text-sm text-stone-500">
                    {f.join(' · ')}
                    {d.warning && <span className="text-[#C94567] font-medium">{f.length ? ' · ' : ''}{d.warning}</span>}
                </p>
            )}
            <div className="space-y-2.5">
                {d.methods.map((m, i) => (
                    <div key={i}>
                        <p className="text-sm font-semibold text-stone-900">
                            {wayOf(m.label) || 'Réchauffage'}
                            {recommended(m.label, i) && <span className="ml-2 text-xs font-medium text-[#E1567A]">conseillé</span>}
                        </p>
                        <p className="text-sm text-stone-600 leading-relaxed">{m.text}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

const chip = (on: boolean) => `h-10 px-4 rounded-full border text-sm font-semibold transition-colors ${on ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-300 hover:border-stone-400'}`;

/** Choices first, a few words only where needed. */
function Editor({ dish, onSave, onCancel }: { dish: Dish; onSave: (d: Dish) => Promise<boolean>; onCancel: () => void }) {
    const [d, setD] = useState<Dish>(dish);
    const [busy, setBusy] = useState(false);
    const [otherFridge, setOtherFridge] = useState(Boolean(dish.fridgeText && !FRIDGE_CHOICES.includes(dish.fridgeText)));
    const ways = d.methods.map(m => wayOf(m.label));

    const setMethod = (i: number, m: Partial<Method>) => setD({ ...d, methods: d.methods.map((x, j) => (j === i ? { ...x, ...m } : x)) });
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

    return (
        <div className="space-y-6">
            <section className="space-y-2">
                <p className="text-sm font-semibold text-stone-900">Combien de temps au frigo ?</p>
                <div className="flex flex-wrap gap-2">
                    {FRIDGE_CHOICES.map(c => (
                        <button key={c} type="button" onClick={() => { setOtherFridge(false); setD({ ...d, fridgeText: c }); }} className={chip(!otherFridge && d.fridgeText === c)}>{c}</button>
                    ))}
                    <button type="button" onClick={() => setOtherFridge(true)} className={chip(otherFridge)}>Autre</button>
                </div>
                {otherFridge && <input autoFocus value={d.fridgeText || ''} onChange={e => setD({ ...d, fridgeText: e.target.value })} placeholder="ex : 6 jours" className={field} />}
            </section>

            <section className="space-y-2">
                <p className="text-sm font-semibold text-stone-900">Ça se congèle ?</p>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setD({ ...d, freezable: true })} className={chip(d.freezable === true)}>Oui</button>
                    <button type="button" onClick={() => setD({ ...d, freezable: false })} className={chip(d.freezable === false)}>Non</button>
                </div>
                {d.freezable !== null && (
                    <input value={d.freezeText || ''} onChange={e => setD({ ...d, freezeText: e.target.value })}
                        placeholder={d.freezable ? 'Précision si besoin : jusqu’à 2 mois' : 'Pourquoi, si besoin : la sauce tranche'} className={field} />
                )}
            </section>

            <section className="space-y-3">
                <div>
                    <p className="text-sm font-semibold text-stone-900">Comment le réchauffer ?</p>
                    <p className="text-xs text-stone-500">La première façon est la conseillée.</p>
                </div>
                {d.methods.map((m, i) => (
                    <div key={i} className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <select value={wayOf(m.label)} onChange={e => setMethod(i, { label: e.target.value, text: WAY_TEXT[e.target.value] || m.text })}
                                className="h-10 flex-1 min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-900">
                                {[...new Set([...WAYS, wayOf(m.label)])].filter(Boolean).map(w => <option key={w} value={w}>{w}</option>)}
                            </select>
                            {d.methods.length > 1 && (
                                <button type="button" aria-label="Retirer cette façon" onClick={() => setD({ ...d, methods: d.methods.filter((_, j) => j !== i) })}
                                    className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-stone-100 flex items-center justify-center"><X className="w-4 h-4" /></button>
                            )}
                        </div>
                        <textarea value={m.text} onChange={e => setMethod(i, { text: e.target.value })} rows={3} className={field} />
                    </div>
                ))}
                {d.methods.length < 3 && (
                    <button type="button" onClick={addWay} className="text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Une autre façon</button>
                )}
            </section>

            <label className="flex items-center gap-3 text-sm font-semibold text-stone-900 cursor-pointer">
                <input type="checkbox" checked={Boolean(d.warning)} onChange={e => setD({ ...d, warning: e.target.checked ? dish.warning || FRESH : null })} className="w-5 h-5 accent-stone-900" />
                Meilleur frais : à manger en premier
            </label>

            <div className="flex items-center gap-3">
                <button type="button" disabled={busy} onClick={save} className="h-11 px-6 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold flex items-center gap-2">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer
                </button>
                <button type="button" onClick={onCancel} className="text-sm font-semibold text-stone-500 px-2">Annuler</button>
            </div>
            <p className="text-xs text-stone-500">Gardé pour ce plat : il revient tout seul chaque fois qu’il est au menu.</p>
        </div>
    );
}

/** One dish: a line, which opens to read, approve or change. */
function DishRow({ dish, open, onToggle, onSave }: { dish: Dish; open: boolean; onToggle: () => void; onSave: (d: Dish) => Promise<boolean> }) {
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const toCheck = dish.source === 'template';
    useEffect(() => { if (!open) setEditing(false); }, [open]);
    const summary = [dish.fridgeText ? `${dish.fridgeText} au frigo` : null, wayOf(dish.methods[0]?.label || '') || null].filter(Boolean).join(' · ');

    return (
        <li>
            <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left flex items-center gap-3 px-4 py-3.5">
                <span className="flex-1 min-w-0">
                    <span className="block font-serif text-[17px] font-semibold text-stone-900 leading-snug">{dish.name}</span>
                    {!open && <span className="block text-[13px] text-stone-500 mt-0.5 truncate">
                        {dish.versionOf ? `${dish.versionLabel ? `Version ${dish.versionLabel.toLowerCase()}` : 'Version modifiée'} de « ${dish.versionOf} »` : summary}
                    </span>}
                </span>
                {toCheck
                    ? <span className="shrink-0 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 px-2.5 py-1">À vérifier</span>
                    : <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-label="Prêt" />}
                <ChevronDown className={`w-4 h-4 shrink-0 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="px-4 pb-5 space-y-4">
                    {editing ? (
                        <Editor dish={dish} onCancel={() => setEditing(false)} onSave={async d => { const ok = await onSave(d); if (ok) setEditing(false); return ok; }} />
                    ) : (
                        <>
                            {toCheck && <p className="text-sm text-amber-800">Nouveau plat : voici ce que propose l’app. Si c’est juste, « C’est bon ».</p>}
                            {dish.source === 'inherited' && <p className="text-sm text-stone-500">Même guide que « {dish.versionOf} ». Changez-le si cette version se garde ou se réchauffe autrement.</p>}
                            <Reading d={dish} />
                            <div className="flex flex-wrap items-center gap-2">
                                {toCheck && (
                                    <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onSave(dish); setBusy(false); }}
                                        className="h-11 px-5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold flex items-center gap-2">
                                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} C’est bon
                                    </button>
                                )}
                                <button type="button" onClick={() => setEditing(true)} className="h-11 px-5 rounded-full border border-stone-300 bg-white text-[15px] font-semibold text-stone-700 hover:border-stone-400">
                                    {dish.source === 'inherited' ? 'Écrire son propre guide' : 'Modifier'}
                                </button>
                            </div>
                        </>
                    )}
                </div>
            )}
        </li>
    );
}

/** « Tout valider »: the whole week's menu in one go, for every client. */
export function ApproveAll({ onApprove }: { onApprove: () => Promise<unknown> }) {
    const [busy, setBusy] = useState(false);
    return (
        <div className="space-y-1.5">
            <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onApprove(); setBusy(false); }}
                className="w-full sm:w-auto h-12 px-6 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Valider tout le menu de la semaine
            </button>
            <p className="text-sm text-stone-500">Une seule fois, pour tous vos clients. Vous pourrez toujours modifier un plat.</p>
        </div>
    );
}

export function DishList({ dishes, onSave }: { dishes: Dish[]; onSave: (d: Dish) => Promise<boolean> }) {
    // The first dish to check opens by itself: the chef sees right away what to look at
    const [open, setOpen] = useState<string | null>(() => dishes.find(d => d.source === 'template')?.name ?? null);
    const save = async (d: Dish) => {
        const ok = await onSave(d);
        if (ok) setOpen(dishes.find(x => x.source === 'template' && x.name !== d.name)?.name ?? null);
        return ok;
    };
    return (
        <ul className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
            {dishes.map(d => (
                <DishRow key={`${d.versionOf || ''}|${d.name}`} dish={d} open={open === d.name} onToggle={() => setOpen(o => (o === d.name ? null : d.name))} onSave={save} />
            ))}
        </ul>
    );
}

// « Titre : texte » ⇄ one field per tip (the title is bold in the PDF)
const tipToText = (t: Tip) => (t.title ? `${t.title} : ${t.text}` : t.text);
function textToTip(v: string): Tip {
    const m = v.match(/^([^:\n]{2,50}?)\s:\s([\s\S]+)$/);
    return m ? { title: m[1].trim(), text: m[2].trim() } : { title: '', text: v.trim() };
}

/**
 * « Le conseil de la cheffe »: a few words at the top of every client's guide this week (owner).
 * Optional; the closing words (the same every week) are tucked behind a link.
 */
export function WeekNote({ weekStart, note, closing, onSave, onLoadPrevious }: {
    weekStart: string;
    note: Note;
    closing: string;
    onSave: (body: object, message: string) => Promise<boolean>;
    onLoadPrevious: () => Promise<Note | null>;
}) {
    const has = note.saved && note.tips.length > 0;
    const [open, setOpen] = useState(false);
    const [greeting, setGreeting] = useState(note.greeting);
    const [tips, setTips] = useState<string[]>(note.tips.map(tipToText));
    const [end, setEnd] = useState(closing);
    const [showEnd, setShowEnd] = useState(false);
    const [busy, setBusy] = useState(false);
    const [copying, setCopying] = useState(false);

    const reset = () => { setGreeting(note.greeting); setTips(note.tips.map(tipToText)); setEnd(closing); setShowEnd(false); setOpen(false); };
    const start = () => { if (!tips.length) setTips(['']); setOpen(true); };
    const copy = async () => {
        setCopying(true);
        const prev = await onLoadPrevious();
        setCopying(false);
        if (prev?.tips.length) { setGreeting(prev.greeting); setTips(prev.tips.map(tipToText)); } else setTips(['']);
        setOpen(true);
    };
    const save = async () => {
        setBusy(true);
        let ok = await onSave({ weekStart, week: { greeting, tips: tips.filter(t => t.trim()).map(textToTip) } }, 'Conseil enregistré');
        if (ok && end !== closing) ok = await onSave({ closing: end }, 'Mot de la fin enregistré');
        setBusy(false);
        if (ok) setOpen(false);
    };

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900">Le conseil de la cheffe</p>
                    <p className="text-xs text-stone-500">Facultatif · en haut du guide de tous vos clients cette semaine</p>
                </div>
                {!open && (
                    <button type="button" onClick={start} className="shrink-0 text-sm font-semibold text-stone-700 underline underline-offset-4 decoration-stone-300 hover:decoration-stone-700">
                        {has ? 'Modifier' : 'Écrire'}
                    </button>
                )}
            </div>
            {!open && has && <p className="text-sm text-stone-600 italic line-clamp-2">{note.tips.map(tipToText).join(' · ')}</p>}
            {!open && !has && (
                <button type="button" disabled={copying} onClick={copy} className="text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1.5">
                    {copying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CopyPlus className="w-4 h-4" />} Reprendre celui de la semaine dernière
                </button>
            )}
            {open && (
                <div className="space-y-3">
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Bonjour</span>
                        <textarea value={greeting} onChange={e => setGreeting(e.target.value)} rows={2} className={field} />
                    </label>
                    {tips.map((t, i) => (
                        <div key={i} className="flex gap-2 items-start">
                            <textarea value={t} onChange={e => setTips(tips.map((x, j) => (j === i ? e.target.value : x)))} rows={3}
                                placeholder="Douceur pour les poissons : passez-les au four doux (140–150 °C)…" className={field} />
                            <button type="button" aria-label="Retirer ce conseil" onClick={() => setTips(tips.filter((_, j) => j !== i))} className="w-10 h-10 shrink-0 rounded-xl text-stone-400 hover:text-red-600 hover:bg-stone-100 flex items-center justify-center"><X className="w-4 h-4" /></button>
                        </div>
                    ))}
                    {tips.length < 5 && <button type="button" onClick={() => setTips([...tips, ''])} className="text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Un autre conseil</button>}
                    {showEnd ? (
                        <label className="block space-y-1">
                            <span className="text-xs font-semibold text-stone-600">Le mot de la fin (le même chaque semaine)</span>
                            <textarea value={end} onChange={e => setEnd(e.target.value)} rows={2} className={field} />
                        </label>
                    ) : (
                        <button type="button" onClick={() => setShowEnd(true)} className="block text-sm font-semibold text-stone-500 underline underline-offset-4">Changer le mot de la fin</button>
                    )}
                    <div className="flex items-center gap-3">
                        <button type="button" disabled={busy} onClick={save} className="h-11 px-6 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold flex items-center gap-2">
                            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer
                        </button>
                        <button type="button" onClick={reset} className="text-sm font-semibold text-stone-500 px-2">Annuler</button>
                    </div>
                </div>
            )}
        </div>
    );
}
