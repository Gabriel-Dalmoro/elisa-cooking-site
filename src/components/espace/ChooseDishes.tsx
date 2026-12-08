'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Heart, History, Lock, PenLine, Refrigerator, Snowflake, ThumbsDown, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PastDishPicker, { type PastDishOption } from '@/components/client/PastDishPicker';
import Frame, { Card, Label, buttonClass, ghostButtonClass } from './Frame';
import AllergyEditor from './AllergyEditor';

/**
 * « Choisir mes plats » in Mon espace. Same rules as the old personal link (/choisir), restyled:
 * two open weeks, the week's dish count, a note per dish, ONE dish replaced (a dish of the season
 * or a free wish), a message to the chef, allergies (add only), a last check, then FINAL.
 */
type Rating = 'love' | 'nope';
interface Dish { id: string; name: string; category: string; description?: string; badge?: string; freezable?: boolean | null; fridgeDays?: number | null; rating?: Rating }
interface Week {
    weekStart: string; weekLabel: string; when: string; dishCount?: number; dishes: Dish[];
    pastDishes: PastDishOption[]; seasonPhrase: string; seasonOfPhrase: string;
    existingSelection: { selectedDishIds: string[]; selectedDishNames: string[]; dishNotes?: Record<string, string>; customDish?: string; submittedAt?: string } | null;
}
export interface MenuData {
    state: 'open' | 'none' | 'closed'; weekLabel?: string | null; weeks?: Week[];
    client: { firstName: string; defaultDishCount: number; allergies: string[]; dislikes: string; cook: string };
}
interface Recap { dishes: { name: string; note: string }[]; customDish: string; submittedAt: string | null; justSent: boolean }

const recapOf = (w: Week): Recap | null => w.existingSelection ? {
    dishes: w.existingSelection.selectedDishIds.map((id, i) => ({ name: w.existingSelection!.selectedDishNames[i] || '', note: w.existingSelection!.dishNotes?.[id] || '' })),
    customDish: w.existingSelection.customDish || '', submittedAt: w.existingSelection.submittedAt || null, justSent: false
} : null;

function Storage({ dish }: { dish: Dish }) {
    if (dish.freezable == null && !dish.fridgeDays) return null;
    return (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-stone-600">
            {dish.freezable === true && <span className="inline-flex items-center gap-1"><Snowflake className="w-3.5 h-3.5 text-sky-600" />Se congèle</span>}
            {dish.freezable === false && <span className="inline-flex items-center gap-1"><Snowflake className="w-3.5 h-3.5 text-stone-400" />Ne se congèle pas</span>}
            {dish.fridgeDays ? <span className="inline-flex items-center gap-1"><Refrigerator className="w-3.5 h-3.5" />≈ {dish.fridgeDays} jour{dish.fridgeDays > 1 ? 's' : ''} au frigo</span> : null}
        </p>
    );
}

export default function ChooseDishes({ data, preview, initialWeek }: { data: MenuData; preview: boolean; initialWeek: string | null }) {
    const cook = data.client.cook || 'Elisa';
    const weeks = data.state === 'open' ? data.weeks || [] : [];
    const [state, setState] = useState(data.state);
    const [closedLabel, setClosedLabel] = useState(data.weekLabel || null);
    const [sent, setSent] = useState<Record<string, Recap>>(() => Object.fromEntries(weeks.flatMap(w => { const r = recapOf(w); return r ? [[w.weekStart, r]] : []; })));
    const [active, setActive] = useState<string | null>(() => (weeks.find(w => w.weekStart === initialWeek) || weeks.find(w => !w.existingSelection) || weeks[0])?.weekStart || null);

    const [selected, setSelected] = useState<string[]>([]);
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [generalNote, setGeneralNote] = useState('');
    const [wantsCustom, setWantsCustom] = useState(false);
    const [customText, setCustomText] = useState('');
    const [pastPick, setPastPick] = useState<PastDishOption | null>(null);
    const [pastOpen, setPastOpen] = useState(false);
    const [allergies, setAllergies] = useState<string[]>(data.client.allergies);
    const [locked, setLocked] = useState<string[]>(data.client.allergies);
    const [dislikes, setDislikes] = useState(data.client.dislikes);
    const [dietOpen, setDietOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const menu = weeks.find(w => w.weekStart === active) || null;
    const recap = menu ? sent[menu.weekStart] || null : null;
    const several = weeks.length > 1;
    const target = Math.min(menu?.dishCount || data.client.defaultDishCount || 4, menu?.dishes.length || 99);
    const menuTarget = wantsCustom ? target - 1 : target;
    const customFilled = wantsCustom && (Boolean(pastPick) || customText.trim().length > 0);
    const customName = pastPick ? pastPick.name : customText.trim();
    const pastDishes = menu?.pastDishes || [];
    const total = selected.length + (customFilled ? 1 : 0);
    const canSend = selected.length === menuTarget && (!wantsCustom || customFilled);
    const canAddCustom = selected.length < target;
    const nameOf = (id: string) => menu?.dishes.find(d => d.id === id)?.name || '';
    const nextToChoose = weeks.find(w => w.weekStart !== active && !sent[w.weekStart]);

    const switchWeek = (ws: string) => {
        if (ws === active) return;
        setActive(ws); setSelected([]); setNotes({}); setGeneralNote(''); setWantsCustom(false); setCustomText(''); setPastPick(null); setError(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const toggle = (id: string) => {
        setError(null);
        setSelected(p => p.includes(id) ? p.filter(x => x !== id) : p.length >= menuTarget ? p : [...p, id]);
    };
    const toggleCustom = () => {
        setError(null);
        if (wantsCustom) { setWantsCustom(false); setPastPick(null); return; }
        if (canAddCustom) setWantsCustom(true);
    };

    const send = async () => {
        if (!menu || !canSend) return;
        setConfirmOpen(false); setBusy(true); setError(null);
        try {
            const res = await fetch('/api/espace/menu', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    weekStart: menu.weekStart, selectedDishIds: selected, dishNotes: notes,
                    customDish: wantsCustom ? customName : '',
                    pastDish: wantsCustom && pastPick ? { weekStart: pastPick.weekStart, dishId: pastPick.id } : null,
                    generalNote, updatedAllergies: allergies, updatedDislikes: dislikes
                })
            });
            const out = await res.json().catch(() => ({}));
            if (res.status === 401) { window.location.href = '/espace/connexion?next=/espace/choisir'; return; }
            if (res.status === 409 && out.alreadySubmitted) { window.location.reload(); return; }
            if (res.status === 409) {
                if (several) { window.location.reload(); return; }
                setClosedLabel(menu.weekLabel); setState('closed'); return;
            }
            if (!res.ok) throw new Error(out.error || `Envoi impossible. Réessayez dans un instant.`);
            setLocked(allergies);
            setSent(p => ({ ...p, [menu.weekStart]: { dishes: selected.map(id => ({ name: nameOf(id), note: notes[id]?.trim() || '' })), customDish: wantsCustom ? customName : '', submittedAt: new Date().toISOString(), justSent: true } }));
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Envoi impossible');
        } finally {
            setBusy(false);
        }
    };

    const back = (
        <Link href="/espace" className="self-start inline-flex items-center gap-1.5 h-11 -ml-1 px-1 text-[15px] font-semibold text-stone-600"><ArrowLeft className="w-5 h-5" />Accueil</Link>
    );

    if (state !== 'open' || !menu) {
        return (
            <Frame preview={preview}>
                {back}
                <Card className="flex flex-col gap-2">
                    <Label>{state === 'closed' ? 'Choix clôturés' : 'Menu de la semaine'}</Label>
                    <h1 className="font-serif text-[24px] font-semibold">{state === 'closed' ? 'Les choix sont fermés' : 'Le menu arrive bientôt'}</h1>
                    <p className="text-[15px] text-stone-600 leading-relaxed">
                        {state === 'closed' ? `Les choix pour la ${(closedLabel || 'semaine').toLowerCase()} sont fermés.` : `${cook} prépare le menu. Vous recevrez un message dès qu’il est prêt.`}
                    </p>
                </Card>
            </Frame>
        );
    }

    const weekSwitch = several && (
        <div role="tablist" aria-label="Semaine" className="grid grid-cols-2 gap-2">
            {weeks.map(w => {
                const on = w.weekStart === active;
                return (
                    <button key={w.weekStart} role="tab" aria-selected={on} type="button" onClick={() => switchWeek(w.weekStart)}
                        className={`rounded-2xl border-2 p-3 text-left min-h-[64px] ${on ? 'border-[#C94567] bg-rose-50' : 'border-stone-200 bg-white'}`}>
                        <span className={`block text-[12px] font-bold uppercase tracking-wide ${on ? 'text-[#A8385A]' : 'text-stone-500'}`}>{w.when}</span>
                        <span className={`block text-[13px] font-semibold mt-0.5 ${sent[w.weekStart] ? 'text-emerald-700' : 'text-amber-800'}`}>{sent[w.weekStart] ? '✓ Envoyé' : 'À choisir'}</span>
                    </button>
                );
            })}
        </div>
    );

    if (recap) {
        const n = recap.dishes.length + (recap.customDish ? 1 : 0);
        return (
            <Frame preview={preview}>
                {back}
                {weekSwitch}
                <Card tone="green" className="flex flex-col gap-4">
                    <div className="flex flex-col items-center text-center gap-2">
                        <span className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><CheckCircle2 className="w-8 h-8" /></span>
                        <h1 className="font-serif text-[24px] font-semibold leading-snug">{recap.justSent ? 'C’est envoyé !' : 'Vos plats sont choisis'}</h1>
                        <p className="text-[15px] text-stone-600">
                            {recap.justSent ? `${cook} a bien reçu vos ${n} plats` : `Vos ${n} plats`} pour la {menu.weekLabel.toLowerCase()}
                            {!recap.justSent && recap.submittedAt ? ` (envoyés le ${new Date(recap.submittedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })})` : ''}.
                        </p>
                    </div>
                    <ul className="bg-stone-50 border border-stone-200 rounded-2xl p-4 flex flex-col gap-2.5 text-[15px]">
                        {recap.dishes.map((d, i) => (
                            <li key={i} className="flex gap-2"><span className="text-emerald-600 font-bold">✓</span><span>{d.name}{d.note && <span className="block text-[13px] text-stone-500 italic">« {d.note} »</span>}</span></li>
                        ))}
                        {recap.customDish && <li className="flex gap-2"><span className="text-[#C94567] font-bold">✎</span><span><span className="block text-[11px] font-bold uppercase tracking-wide text-[#A8385A]">Sur mesure</span>{recap.customDish}</span></li>}
                    </ul>
                    <p className="text-[13px] text-stone-500 flex items-center justify-center gap-1.5 text-center"><Lock className="w-3.5 h-3.5 shrink-0" />Vos choix sont enregistrés et définitifs.</p>
                    {preview && recap.justSent && <p className="text-[13px] font-semibold text-amber-800 text-center">Aperçu : rien n’a été enregistré ni envoyé.</p>}
                    {nextToChoose
                        ? <button type="button" onClick={() => switchWeek(nextToChoose.weekStart)} className={buttonClass}>Choisir pour la {nextToChoose.when.toLowerCase()} <ArrowRight className="w-5 h-5" /></button>
                        : <Link href="/espace" className={ghostButtonClass}>Retour à l’accueil</Link>}
                </Card>
            </Frame>
        );
    }

    const missing = menuTarget - selected.length;
    return (
        <Frame preview={preview} tabs={false}>
            {back}
            {weekSwitch}
            <div className="px-1 flex flex-col gap-1">
                <p className="text-[13px] font-bold uppercase tracking-wide text-[#A8385A]">{menu.when} · {menu.weekLabel}</p>
                <h1 className="font-serif text-[28px] font-semibold leading-tight">Choisissez vos {target} plats</h1>
                <p className="text-[15px] text-stone-600 leading-relaxed">Parmi les {menu.dishes.length} plats de la semaine. Touchez un plat pour le choisir.</p>
            </div>

            <button type="button" onClick={() => setDietOpen(true)} className="bg-white border border-stone-200 rounded-2xl px-4 py-3 text-left flex items-center gap-3 min-h-[56px]">
                <span className="flex-1 min-w-0">
                    <span className="block text-[12px] font-bold uppercase tracking-wide text-stone-500">Allergies et à éviter</span>
                    <span className="block text-[15px] text-stone-800 truncate">{[...allergies, dislikes].filter(Boolean).join(' · ') || 'Aucune'}</span>
                </span>
                <span className="text-[14px] font-semibold text-[#C94567]">Modifier</span>
            </button>

            <ul className="flex flex-col gap-3">
                {menu.dishes.map(d => {
                    const on = selected.includes(d.id);
                    const full = !on && selected.length >= menuTarget;
                    return (
                        <li key={d.id} className={`rounded-3xl border bg-white transition-colors ${on ? 'border-[#C94567] ring-2 ring-[#C94567]/20' : 'border-stone-200'}`}>
                            <button type="button" onClick={() => toggle(d.id)} aria-pressed={on} className={`w-full text-left p-4 flex items-start gap-3.5 ${full ? 'opacity-60' : ''}`}>
                                <span className={`mt-0.5 w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 ${on ? 'bg-[#C94567] border-[#C94567] text-white' : 'border-stone-300 bg-white'}`}>{on && <Check className="w-4 h-4 stroke-[3]" />}</span>
                                <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                                    <span className="flex flex-wrap gap-1.5">
                                        <span className="text-[12px] font-semibold bg-stone-100 text-stone-700 rounded-full px-2.5 py-0.5">{d.category}</span>
                                        {d.badge && <span className="text-[12px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full px-2.5 py-0.5">✓ {d.badge}</span>}
                                        {d.rating === 'love' && <span className="text-[12px] font-bold bg-rose-50 text-[#A8385A] rounded-full px-2.5 py-0.5 inline-flex items-center gap-1"><Heart className="w-3 h-3" fill="currentColor" />Votre coup de cœur</span>}
                                        {d.rating === 'nope' && <span className="text-[12px] font-semibold bg-stone-100 text-stone-600 rounded-full px-2.5 py-0.5 inline-flex items-center gap-1"><ThumbsDown className="w-3 h-3" />Pas pour vous</span>}
                                    </span>
                                    <span className="font-serif text-[18px] font-semibold leading-snug text-stone-900">{d.name}</span>
                                    <Storage dish={d} />
                                    {d.description && <span className="text-[14px] text-stone-600 leading-relaxed">{d.description}</span>}
                                </span>
                            </button>
                            {on && (
                                <div className="px-4 pb-4 -mt-1">
                                    <label htmlFor={`note-${d.id}`} className="text-[13px] font-semibold text-stone-700">Une consigne pour ce plat ? (facultatif)</label>
                                    <input id={`note-${d.id}`} type="text" value={notes[d.id] || ''} onChange={e => setNotes(p => ({ ...p, [d.id]: e.target.value }))} maxLength={300}
                                        placeholder="Ex : sans oignons, sauce à part" className="mt-1 h-11 w-full rounded-xl border border-stone-300 px-3 text-[16px] focus:outline-none focus:ring-2 focus:ring-[#C94567]" />
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>

            {/* ONE dish of their own, instead of a menu dish */}
            <section className={`rounded-3xl border bg-white ${wantsCustom ? 'border-[#C94567] ring-2 ring-[#C94567]/20' : 'border-dashed border-stone-300'}`}>
                <button type="button" onClick={toggleCustom} disabled={!wantsCustom && !canAddCustom} aria-pressed={wantsCustom} className="w-full text-left p-4 flex items-start gap-3.5 disabled:opacity-60">
                    <span className={`mt-0.5 w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 ${wantsCustom ? 'bg-[#C94567] border-[#C94567] text-white' : 'border-stone-300'}`}>{wantsCustom ? <Check className="w-4 h-4 stroke-[3]" /> : <PenLine className="w-3.5 h-3.5 text-stone-400" />}</span>
                    <span className="flex-1 min-w-0">
                        <span className="block font-serif text-[18px] font-semibold leading-snug">Envie d’autre chose ?</span>
                        <span className="block text-[14px] text-stone-600 leading-relaxed mt-1">
                            {!wantsCustom && !canAddCustom
                                ? 'Retirez un plat de votre choix pour en demander un autre.'
                                : pastDishes.length ? `Un plat déjà cuisiné ${menu.seasonPhrase}, ou une envie à vous. Il remplace un de vos ${target} plats.` : `Une envie à vous. Elle remplace un de vos ${target} plats.`}
                        </span>
                    </span>
                </button>
                {!wantsCustom && canAddCustom && pastDishes.length > 0 && (
                    <div className="px-4 pb-4"><button type="button" onClick={() => setPastOpen(true)} className={`${ghostButtonClass} w-full gap-2 text-[#A8385A] border-rose-200`}><History className="w-4 h-4" />Voir les {pastDishes.length} plats déjà cuisinés</button></div>
                )}
                {wantsCustom && pastPick && (
                    <div className="px-4 pb-4">
                        <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-3.5 flex items-start gap-3">
                            <History className="w-5 h-5 text-[#C94567] shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="font-serif font-semibold text-[17px] leading-snug">{pastPick.name}</p>
                                <p className="text-[13px] text-stone-500">Déjà cuisiné · {pastPick.cookedWeek.toLowerCase()}</p>
                                <button type="button" onClick={() => setPastOpen(true)} className="text-[14px] font-semibold text-[#C94567] py-1.5">Choisir un autre plat</button>
                            </div>
                            <button type="button" onClick={() => setPastPick(null)} aria-label="Retirer ce plat" className="w-11 h-11 -m-2 flex items-center justify-center text-stone-500"><X className="w-5 h-5" /></button>
                        </div>
                    </div>
                )}
                {wantsCustom && !pastPick && (
                    <div className="px-4 pb-4 flex flex-col gap-2.5">
                        {pastDishes.length > 0 && <>
                            <button type="button" onClick={() => setPastOpen(true)} className={`${buttonClass} h-12 text-[15px]`}><History className="w-4 h-4" />Choisir parmi les plats {menu.seasonOfPhrase}</button>
                            <p className="text-center text-[13px] font-semibold text-stone-500">ou décrivez votre envie</p>
                        </>}
                        <textarea rows={2} value={customText} onChange={e => setCustomText(e.target.value)} maxLength={500} placeholder="Ex : un gratin dauphinois comme la dernière fois"
                            className="w-full rounded-2xl border border-stone-300 p-3 text-[16px] focus:outline-none focus:ring-2 focus:ring-[#C94567]" />
                    </div>
                )}
            </section>

            <Card className="flex flex-col gap-2">
                <label htmlFor="general" className="font-semibold text-[15px]">Un mot pour {cook} cette semaine ? <span className="font-normal text-stone-500">(facultatif)</span></label>
                <textarea id="general" rows={2} value={generalNote} onChange={e => setGeneralNote(e.target.value)} maxLength={1000} placeholder="Ex : merci de ranger les boîtes en bas du frigo"
                    className="w-full rounded-2xl border border-stone-300 p-3 text-[16px] focus:outline-none focus:ring-2 focus:ring-[#C94567]" />
            </Card>
            <div className="h-24" aria-hidden />

            {/* Sticky: count + send */}
            <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 pb-[env(safe-area-inset-bottom)]">
                <div className="mx-auto max-w-md px-4 py-3 flex flex-col gap-2">
                    {error && <p role="alert" className="text-[13px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
                    <div className="flex items-center gap-3">
                        <div className="min-w-0">
                            <p className="font-serif text-[20px] font-semibold leading-none">{total} / {target}</p>
                            <p className="text-[12px] text-stone-500 mt-1">{canSend ? 'C’est complet' : missing > 0 ? `Encore ${missing} plat${missing > 1 ? 's' : ''}` : 'Décrivez votre envie'}</p>
                        </div>
                        <button type="button" disabled={!canSend || busy} onClick={() => setConfirmOpen(true)} className={`${buttonClass} flex-1`}>{busy ? 'Envoi…' : 'Envoyer mes choix'}</button>
                    </div>
                </div>
            </div>

            <PastDishPicker open={pastOpen} onOpenChange={setPastOpen} dishes={pastDishes} seasonPhrase={menu.seasonPhrase} seasonOfPhrase={menu.seasonOfPhrase} replaceCount={target}
                onPick={d => { setError(null); setPastPick(d); setWantsCustom(true); setPastOpen(false); }} />

            <Dialog open={dietOpen} onOpenChange={setDietOpen}>
                <DialogContent className="sm:max-w-md bg-white rounded-3xl max-h-[90dvh] overflow-y-auto">
                    <DialogHeader><DialogTitle className="font-serif text-xl text-left">Allergies et à éviter</DialogTitle></DialogHeader>
                    <p className="text-[14px] text-stone-600">{cook} en tient compte pour cette séance et les suivantes. Envoyé avec vos choix.</p>
                    <AllergyEditor allergies={allergies} locked={locked} dislikes={dislikes} cook={cook} onAllergies={setAllergies} onDislikes={setDislikes} />
                    <button type="button" onClick={() => setDietOpen(false)} className={`${buttonClass} mt-2`}>Valider</button>
                </DialogContent>
            </Dialog>

            {/* Final once sent: one last look */}
            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogContent className="sm:max-w-md bg-white rounded-3xl max-h-[90dvh] overflow-y-auto">
                    <DialogHeader><DialogTitle className="font-serif text-xl text-left">Envoyer vos {target} plats à {cook} ?</DialogTitle></DialogHeader>
                    <p className="text-[14px] font-semibold text-[#A8385A] -mt-1">Pour la {menu.weekLabel.toLowerCase()}</p>
                    <ul className="bg-stone-50 border border-stone-200 rounded-2xl p-4 flex flex-col gap-2 text-[15px]">
                        {selected.map(id => <li key={id} className="flex gap-2"><span className="text-emerald-600 font-bold">✓</span>{nameOf(id)}</li>)}
                        {customFilled && <li className="flex gap-2"><span className="text-[#C94567] font-bold">✎</span><span><strong>{pastPick ? 'Déjà cuisiné :' : 'Sur mesure :'}</strong> {customName}</span></li>}
                    </ul>
                    <p className="text-[14px] text-stone-600 flex items-start gap-2"><Lock className="w-4 h-4 shrink-0 mt-0.5" />Une fois envoyés, vos choix sont définitifs.</p>
                    <div className="flex flex-col gap-2 mt-1">
                        <button type="button" onClick={send} disabled={busy} className={buttonClass}>Envoyer à {cook}</button>
                        <button type="button" onClick={() => setConfirmOpen(false)} className={ghostButtonClass}>Revenir</button>
                    </div>
                </DialogContent>
            </Dialog>
        </Frame>
    );
}
