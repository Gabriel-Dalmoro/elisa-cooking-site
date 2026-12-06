'use client';

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CalendarCheck, CalendarDays, Check, ChevronLeft, ChevronRight, Loader2, Moon, Repeat, Sun } from 'lucide-react';

type Slot = 'Matin' | 'Après-midi';
type Freq = 'once' | 'weekly' | 'biweekly' | 'monthly';
interface Day { date: string; slots: Record<Slot, boolean> }
interface Hold { date: string; timeSlot: Slot; everyWeeks: number | null; status: 'held' | 'confirmed'; expiresAt: string; avanceImmediate: boolean }
interface Data {
    testMode: boolean;
    readOnly: boolean;
    lead: { firstName: string; frequency: Freq; dishCount: number | null; personCount: number | null; avanceImmediate: boolean | null; status: string };
    hold: Hold | null;
    zone?: 'inside' | 'outside' | 'unknown';
    frequency: Freq;
    days: Day[];
}

const SLOTS: Slot[] = ['Matin', 'Après-midi'];
const FREQ_LABELS: Record<Freq, string> = { once: 'Une fois', weekly: 'Chaque semaine', biweekly: 'Toutes les 2 semaines', monthly: 'Toutes les 4 semaines' };
const FREQ_SHORT: Record<Freq, string> = { once: 'Une fois', weekly: 'Chaque semaine', biweekly: 'Toutes les 2 sem.', monthly: 'Toutes les 4 sem.' };
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = (iso: string) => cap(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utc(iso)));
const monthLabel = (ym: string) => cap(new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(`${ym}-15`)));
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/** The weeks of a month (Monday first), each day as an ISO date or null outside the month. */
function monthGrid(ym: string): (string | null)[][] {
    const first = utc(`${ym}-01`);
    const offset = (first.getUTCDay() + 6) % 7;
    const days: (string | null)[] = Array(offset).fill(null);
    for (let d = new Date(first); isoOf(d).startsWith(ym); d = new Date(d.getTime() + 86400000)) days.push(isoOf(d));
    while (days.length % 7) days.push(null);
    return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}

/**
 * The client's private booking page, laid out like a booking calendar: the month on the left with
 * the free days lit, the chosen day on the right (morning or afternoon, avance immédiate, book).
 * On a phone the same pieces are stacked. It's a request: the team confirms it within 24 h.
 */
export default function BookingPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = use(params);
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [freq, setFreq] = useState<Freq | null>(null);
    const [selDay, setSelDay] = useState<string | null>(null);
    const [slot, setSlot] = useState<Slot | null>(null);
    const [avance, setAvance] = useState<boolean | null>(null);
    const [month, setMonth] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [changing, setChanging] = useState(false);
    const [paused, setPaused] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async (f?: Freq) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/booking/${encodeURIComponent(token)}${f ? `?every=${f}` : ''}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Lien introuvable');
            if (d.paused) { setPaused(true); return; }
            setData(d);
            setFreq(prev => prev ?? d.frequency);
            setAvance(prev => (prev === null ? d.lead.avanceImmediate : prev));
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Lien introuvable');
        } finally {
            setLoading(false);
        }
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const byDate = useMemo(() => new Map((data?.days || []).map(d => [d.date, d])), [data]);
    const months = useMemo(() => {
        const list = [...new Set((data?.days || []).map(d => d.date.slice(0, 7)))].sort();
        return list.length ? list : [todayIso().slice(0, 7)];
    }, [data]);
    // Show the first month with a free day; stay on the month the client is looking at when possible
    useEffect(() => { setMonth(m => (m && months.includes(m) ? m : months[0])); }, [months]);
    // A day that is no longer free (another rhythm, someone else booked) is unselected
    useEffect(() => {
        if (selDay && !byDate.has(selDay)) { setSelDay(null); setSlot(null); }
        else if (selDay && slot && !byDate.get(selDay)!.slots[slot]) setSlot(null);
    }, [byDate, selDay, slot]);

    const changeFreq = (f: Freq) => { if (f === freq) return; setFreq(f); load(f); };

    const chooseDay = (iso: string) => {
        const day = byDate.get(iso);
        if (!day) return;
        setSelDay(iso);
        const open = SLOTS.filter(s => day.slots[s]);
        setSlot(open.length === 1 ? open[0] : null);
        // Phone: bring the morning / afternoon choice into view
        if (window.matchMedia('(max-width: 1023px)').matches) {
            setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
        }
    };

    const submit = async () => {
        if (!selDay || !slot || avance === null || !freq) return;
        setSending(true);
        try {
            const res = await fetch(`/api/booking/${encodeURIComponent(token)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: selDay, timeSlot: slot, frequency: freq, avanceImmediate: avance })
            });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Réservation impossible');
            setChanging(false);
            setSelDay(null);
            setSlot(null);
            await load(freq);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Réservation impossible');
            load(freq);
        } finally {
            setSending(false);
        }
    };

    const shell = (children: React.ReactNode, wide = false) => (
        <main className="min-h-screen bg-stone-100/70 flex flex-col">
            <header className="h-16 shrink-0 flex items-center justify-center px-4">
                <Link href="/" className="flex items-center gap-2.5">
                    <Image src="/icon.png" alt="" width={30} height={30} className="rounded-lg" />
                    <span className="font-bold text-[15px] tracking-tight text-stone-900">Elisa <span className="text-[#E1567A]">Batch Cooking</span></span>
                </Link>
            </header>
            <div className={`flex-1 w-full mx-auto px-3 sm:px-4 pb-8 lg:pb-10 lg:flex lg:flex-col lg:justify-center ${wide ? 'max-w-5xl' : 'max-w-lg'}`}>
                {children}
            </div>
        </main>
    );

    // Live site, booking not switched on yet: the page exists, greyed out, « bientôt disponible »
    if (paused) {
        return shell(
            <div className="bg-white rounded-3xl border border-stone-200 shadow-sm p-6 sm:p-8 text-center space-y-3">
                <span className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 text-[#E1567A] flex items-center justify-center"><CalendarDays className="w-6 h-6" /></span>
                <h1 className="font-serif font-semibold text-2xl text-stone-900">Bientôt disponible</h1>
                <p className="text-sm text-stone-600 leading-relaxed">La réservation en ligne arrive très bientôt. En attendant, Elisa vous contacte directement pour choisir votre créneau.</p>
            </div>
        );
    }
    if (!data && !error) return shell(<div className="flex justify-center py-20 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>);
    if (!data) return shell(<div className="bg-white rounded-3xl border border-stone-200 p-8 text-center text-stone-600">{error}</div>);

    const hold = data.hold;
    if (hold && !changing) {
        const confirmed = hold.status === 'confirmed';
        return shell(
            <div className="bg-white rounded-3xl border border-stone-200 shadow-sm p-6 sm:p-8 text-center space-y-4">
                <span className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${confirmed ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-[#E1567A]'}`}>
                    <CalendarCheck className="w-7 h-7" />
                </span>
                <h1 className="font-serif font-semibold text-3xl text-stone-900">{confirmed ? 'C’est confirmé !' : `Merci ${data.lead.firstName} !`}</h1>
                {!confirmed && <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1 text-xs font-bold uppercase tracking-wider">Demande envoyée</p>}
                <p className="text-lg text-stone-800">
                    {dayLabel(hold.date)}, <strong>{hold.timeSlot.toLowerCase()}</strong>
                    {hold.everyWeeks ? <span className="block text-base text-stone-500">{FREQ_LABELS[hold.everyWeeks === 1 ? 'weekly' : hold.everyWeeks === 2 ? 'biweekly' : 'monthly'].toLowerCase()}</span> : null}
                </p>
                {!confirmed && (
                    <>
                        <p className="text-stone-800 font-semibold">L’équipe vous confirme ce créneau sous 24 h, par e-mail.</p>
                        {data.zone === 'outside' && <p className="text-stone-600">Votre adresse est un peu en dehors de notre zone habituelle : nous regardons ce qui est possible.</p>}
                        <p className="text-stone-600">Le créneau est mis de côté pour vous en attendant. Rien à payer maintenant.</p>
                        <button type="button" onClick={() => setChanging(true)} className="text-sm font-semibold text-stone-500 underline">Choisir un autre créneau</button>
                    </>
                )}
            </div>
        );
    }

    const shown = month || months[0];
    const monthIdx = months.indexOf(shown);
    const today = todayIso();
    const day = selDay ? byDate.get(selDay) : undefined;
    const recurring = freq && freq !== 'once';
    const formula = [data.lead.dishCount && `${data.lead.dishCount} recettes`, data.lead.personCount && `${data.lead.personCount} personnes`].filter(Boolean).join(' · ');
    const ready = Boolean(selDay && slot && avance !== null && !data.readOnly);

    const banner = data.testMode
        ? <div className="bg-violet-50 border border-violet-200 text-violet-900 rounded-2xl px-4 py-2.5 text-sm text-center">{data.readOnly ? 'Aperçu de test : ce lien est celui d’un vrai client, la réservation est désactivée ici.' : 'Aperçu de test : réservation de test, rien n’est envoyé.'}</div>
        : data.readOnly ? <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-2.5 text-sm text-center">Ce lien est un lien de test.</div> : null;

    return shell(
        <div className="space-y-3">
            {banner}
            {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-2.5 text-sm text-center">{error}</div>}

            <div className="bg-white rounded-3xl border border-stone-200 shadow-[0_12px_40px_-20px_rgba(0,0,0,0.18)] overflow-hidden lg:grid lg:grid-cols-[17rem_1fr_19rem]">
                {/* 1 · Who, what, how often */}
                <section className="p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-stone-100 space-y-5">
                    <div className="space-y-1.5">
                        <h1 className="font-serif font-semibold text-2xl sm:text-[28px] leading-tight text-stone-900">Bonjour {data.lead.firstName} !</h1>
                        <p className="text-sm text-stone-600 leading-relaxed">Choisissez le jour où nous venons cuisiner chez vous.</p>
                        {formula && <p className="text-sm font-medium text-stone-800">{formula}</p>}
                        {data.zone === 'inside' && <p className="text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1.5">✓ Vous êtes dans notre zone habituelle.</p>}
                        {data.zone === 'outside' && <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5">Votre adresse est un peu en dehors de notre zone habituelle. Envoyez quand même votre demande : l’équipe regarde ce qui est possible.</p>}
                    </div>
                    <div className="space-y-2">
                        <p className="t-label flex items-center gap-1.5"><Repeat className="w-3.5 h-3.5" /> À quelle fréquence ?</p>
                        <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                            {(Object.keys(FREQ_LABELS) as Freq[]).map(f => (
                                <button key={f} type="button" onClick={() => changeFreq(f)} aria-pressed={freq === f}
                                    className={`h-10 px-2 lg:px-3 rounded-xl border text-sm font-semibold flex items-center justify-center lg:justify-start gap-2 transition-colors ${freq === f ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'}`}>
                                    <span className={`hidden lg:block w-3.5 h-3.5 rounded-full border-2 shrink-0 ${freq === f ? 'border-white bg-[#E1567A]' : 'border-stone-300'}`} />
                                    <span className="whitespace-nowrap"><span className="lg:hidden">{FREQ_SHORT[f]}</span><span className="hidden lg:inline">{FREQ_LABELS[f]}</span></span>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 2 · The month */}
                <section className="p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-stone-100">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="font-semibold text-lg text-stone-900 flex items-center gap-2">
                            {monthLabel(shown)}
                            {loading && <Loader2 className="w-4 h-4 animate-spin text-stone-400" />}
                        </h2>
                        <div className="flex gap-1">
                            <button type="button" aria-label="Mois précédent" disabled={monthIdx <= 0} onClick={() => setMonth(months[monthIdx - 1])}
                                className="w-9 h-9 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:text-stone-200 disabled:hover:bg-transparent">
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            <button type="button" aria-label="Mois suivant" disabled={monthIdx >= months.length - 1} onClick={() => setMonth(months[monthIdx + 1])}
                                className="w-9 h-9 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:text-stone-200 disabled:hover:bg-transparent">
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
                        {WEEKDAYS.map((w, i) => <span key={i} className="text-[11px] font-semibold text-stone-400 pb-1">{w}</span>)}
                        {monthGrid(shown).flat().map((iso, i) => {
                            if (!iso) return <span key={i} />;
                            const free = byDate.has(iso);
                            const on = iso === selDay;
                            return (
                                <button key={iso} type="button" disabled={!free} onClick={() => chooseDay(iso)} aria-pressed={on}
                                    aria-label={free ? dayLabel(iso) : undefined}
                                    className={`relative aspect-square max-h-14 w-full mx-auto rounded-full text-[15px] flex items-center justify-center transition-colors ${
                                        on ? 'bg-[#E1567A] text-white font-bold'
                                            : free ? 'bg-rose-50 text-[#c94567] font-bold hover:bg-rose-100'
                                                : 'text-stone-300'
                                    }`}>
                                    {Number(iso.slice(8))}
                                    {iso === today && <span className={`absolute bottom-1.5 w-1 h-1 rounded-full ${on ? 'bg-white' : 'bg-stone-400'}`} />}
                                </button>
                            );
                        })}
                    </div>
                    {data.days.length === 0 ? (
                        <p className="mt-4 text-sm text-stone-600 text-center">
                            Plus de jour libre sur les prochaines semaines{recurring ? ' pour ce rythme' : ''}. Écrivez-nous, nous trouverons une solution.
                        </p>
                    ) : (
                        <p className="mt-4 text-xs text-stone-500 flex items-center justify-center gap-2">
                            <span className="w-3 h-3 rounded-full bg-rose-50 ring-1 ring-rose-200" /> Jours libres
                        </p>
                    )}
                </section>

                {/* 3 · The chosen day */}
                <section ref={panelRef} className="p-5 sm:p-6 bg-stone-50/60 flex flex-col gap-5 scroll-mt-4">
                    {!day ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-6 lg:py-0 text-stone-500">
                            <span className="w-12 h-12 rounded-2xl bg-white border border-stone-200 flex items-center justify-center"><CalendarDays className="w-5 h-5 text-stone-400" /></span>
                            <p className="text-sm max-w-[14rem]">Choisissez un jour libre dans le calendrier.</p>
                        </div>
                    ) : (
                        <>
                            <div className="space-y-2.5">
                                <h2 className="font-semibold text-stone-900">{dayLabel(day.date)}</h2>
                                <div className="grid grid-cols-2 gap-2">
                                    {SLOTS.map(s => (
                                        <button key={s} type="button" disabled={!day.slots[s]} onClick={() => setSlot(s)} aria-pressed={slot === s}
                                            className={`h-14 rounded-2xl border text-sm font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                                                slot === s ? 'bg-[#E1567A] border-[#E1567A] text-white'
                                                    : day.slots[s] ? 'bg-white border-stone-300 text-stone-800 hover:border-[#E1567A]'
                                                        : 'bg-stone-100 border-stone-100 text-stone-300'
                                            }`}>
                                            <span className="flex items-center gap-1.5">{s === 'Matin' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}{s}</span>
                                            {!day.slots[s] && <span className="text-[11px] font-medium">Complet</span>}
                                        </button>
                                    ))}
                                </div>
                                {recurring && <p className="text-xs text-stone-500">Puis {FREQ_LABELS[freq!].toLowerCase()}, le même jour, au même moment.</p>}
                            </div>

                            <div className="space-y-2">
                                <p className="text-sm font-semibold text-stone-800">Avance immédiate du crédit d’impôt ?</p>
                                <p className="text-xs text-stone-500 leading-relaxed">L’URSSAF règle directement la moitié : vous ne payez que 50 %.</p>
                                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-200/60">
                                    {[true, false].map(v => (
                                        <button key={String(v)} type="button" onClick={() => setAvance(v)} aria-pressed={avance === v}
                                            className={`h-9 rounded-lg text-sm font-semibold transition-colors ${avance === v ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'}`}>
                                            {v ? 'Oui' : 'Non'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    <div className="mt-auto space-y-2 sticky bottom-3 lg:static">
                        <button type="button" disabled={!ready || sending} onClick={submit}
                            className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold shadow-lg shadow-rose-900/15 disabled:bg-stone-300 disabled:shadow-none flex items-center justify-center gap-2 transition-colors">
                            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                            {!selDay ? 'Choisissez un jour' : !slot ? 'Matin ou après-midi ?' : avance === null ? 'Avance immédiate ?' : 'Envoyer ma demande'}
                        </button>
                        <p className="text-[11px] text-stone-500 text-center">L’équipe vous confirme sous 24 h. Rien à payer maintenant.</p>
                        {hold && <button type="button" onClick={() => setChanging(false)} className="w-full text-sm text-stone-500 underline">Garder mon créneau actuel</button>}
                    </div>
                </section>
            </div>
        </div>,
        true
    );
}
