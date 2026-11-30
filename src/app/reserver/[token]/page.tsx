'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Check, Loader2, Moon, Sun } from 'lucide-react';

type Slot = 'Matin' | 'Après-midi';
type Freq = 'once' | 'weekly' | 'biweekly' | 'monthly';
interface Day { date: string; slots: Record<Slot, boolean> }
interface Hold { date: string; timeSlot: Slot; everyWeeks: number | null; status: 'held' | 'confirmed'; expiresAt: string; avanceImmediate: boolean }
interface Data {
    testMode: boolean;
    readOnly: boolean;
    lead: { firstName: string; frequency: Freq; dishCount: number | null; personCount: number | null; avanceImmediate: boolean | null; status: string };
    hold: Hold | null;
    frequency: Freq;
    days: Day[];
}

const FREQ_LABELS: Record<Freq, string> = { once: 'Une fois', weekly: 'Chaque semaine', biweekly: 'Toutes les 2 semaines', monthly: 'Toutes les 4 semaines' };
const dayLabel = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};
const weekOf = (iso: string) => {
    const d = new Date(`${iso}T12:00:00Z`);
    const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000);
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(monday);
};
const until = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));

/**
 * The client's private booking page: pick a morning or afternoon among the team's free slots,
 * once or recurring, and say whether they use the avance immédiate. The slot is held 24 h.
 */
export default function BookingPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = use(params);
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [freq, setFreq] = useState<Freq | null>(null);
    const [pick, setPick] = useState<{ date: string; slot: Slot } | null>(null);
    const [avance, setAvance] = useState<boolean | null>(null);
    const [sending, setSending] = useState(false);
    const [changing, setChanging] = useState(false);

    const load = useCallback(async (f?: Freq) => {
        try {
            const res = await fetch(`/api/booking/${encodeURIComponent(token)}${f ? `?every=${f}` : ''}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Lien introuvable');
            setData(d);
            setFreq(prev => prev ?? d.frequency);
            setAvance(prev => (prev === null ? d.lead.avanceImmediate : prev));
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Lien introuvable');
        }
    }, [token]);
    useEffect(() => { load(); }, [load]);

    const changeFreq = (f: Freq) => { setFreq(f); setPick(null); load(f); };

    const weeks = useMemo(() => {
        const groups = new Map<string, Day[]>();
        for (const d of data?.days || []) groups.set(weekOf(d.date), [...(groups.get(weekOf(d.date)) || []), d]);
        return [...groups.entries()];
    }, [data]);

    const submit = async () => {
        if (!pick || avance === null || !freq) return;
        setSending(true);
        try {
            const res = await fetch(`/api/booking/${encodeURIComponent(token)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: pick.date, timeSlot: pick.slot, frequency: freq, avanceImmediate: avance })
            });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Réservation impossible');
            setChanging(false);
            setPick(null);
            await load(freq);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Réservation impossible');
            load(freq);
        } finally {
            setSending(false);
        }
    };

    const shell = (children: React.ReactNode) => (
        <main className="min-h-screen bg-stone-50 pt-28 pb-16 px-4">
            <div className="max-w-xl mx-auto space-y-5">{children}</div>
        </main>
    );

    if (!data && !error) return shell(<div className="flex justify-center py-20 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>);
    if (!data) return shell(<div className="bg-white rounded-3xl border border-stone-200 p-8 text-center text-stone-600">{error}</div>);

    const hold = data.hold;
    if (hold && !changing) {
        const confirmed = hold.status === 'confirmed';
        return shell(
            <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 text-center space-y-4">
                <span className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${confirmed ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-[#E1567A]'}`}>
                    <CalendarCheck className="w-7 h-7" />
                </span>
                <h1 className="font-serif font-semibold text-3xl text-stone-900">{confirmed ? 'C’est confirmé !' : `Merci ${data.lead.firstName} !`}</h1>
                <p className="text-lg text-stone-800">
                    {dayLabel(hold.date)}, <strong>{hold.timeSlot.toLowerCase()}</strong>
                    {hold.everyWeeks ? <span className="block text-base text-stone-500">{FREQ_LABELS[hold.everyWeeks === 1 ? 'weekly' : hold.everyWeeks === 2 ? 'biweekly' : 'monthly'].toLowerCase()}</span> : null}
                </p>
                {!confirmed && (
                    <>
                        <p className="text-stone-600">Ce créneau est réservé pour vous jusqu’à {until(hold.expiresAt)}.</p>
                        <p className="text-stone-600">
                            {hold.avanceImmediate
                                ? 'Elisa vous contacte pour activer l’avance immédiate du crédit d’impôt (vous ne payez que la moitié). Votre créneau est confirmé dès que tout est validé.'
                                : 'Elisa vous envoie votre facture avec un lien de paiement. Votre créneau est confirmé dès le paiement reçu.'}
                        </p>
                        <button type="button" onClick={() => setChanging(true)} className="text-sm font-semibold text-stone-500 underline">Choisir un autre créneau</button>
                    </>
                )}
            </div>
        );
    }

    return shell(
        <>
            <div className="text-center space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E1567A]">Elisa Batch Cooking</p>
                <h1 className="font-serif font-semibold text-3xl sm:text-4xl text-stone-900">Bonjour {data.lead.firstName} !</h1>
                <p className="text-stone-600">Choisissez votre créneau. Nous venons cuisiner chez vous le matin ou l’après-midi.</p>
            </div>

            {data.testMode && (
                <div className="bg-violet-50 border border-violet-200 text-violet-900 rounded-2xl p-3 text-sm text-center">
                    {data.readOnly ? 'Aperçu de test : ce lien est celui d’un vrai client, la réservation est désactivée ici.' : 'Aperçu de test : réservation de test, rien n’est envoyé.'}
                </div>
            )}
            {!data.testMode && data.readOnly && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm text-center">Ce lien est un lien de test.</div>
            )}
            {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm text-center">{error}</div>}

            <section className="space-y-2">
                <h2 className="text-sm font-semibold text-stone-700">À quelle fréquence ?</h2>
                <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(FREQ_LABELS) as Freq[]).map(f => (
                        <button key={f} type="button" onClick={() => changeFreq(f)}
                            className={`h-12 rounded-2xl border text-sm font-semibold transition-colors ${freq === f ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-200'}`}>
                            {FREQ_LABELS[f]}
                        </button>
                    ))}
                </div>
            </section>

            <section className="space-y-3">
                <h2 className="text-sm font-semibold text-stone-700">{freq && freq !== 'once' ? 'Votre premier créneau' : 'Votre créneau'}</h2>
                {weeks.length === 0 && (
                    <div className="bg-white rounded-3xl border border-stone-200 p-6 text-center text-stone-600">
                        Plus de créneau libre sur les prochaines semaines{freq !== 'once' ? ' pour ce rythme' : ''}. Écrivez-nous, nous trouverons une solution.
                    </div>
                )}
                {weeks.map(([week, days]) => (
                    <div key={week} className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-stone-400 px-1">Semaine du {week}</p>
                        <div className="bg-white rounded-3xl border border-stone-200 divide-y divide-stone-100 overflow-hidden">
                            {days.map(d => (
                                <div key={d.date} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
                                    <span className="sm:flex-1 text-[15px] font-medium text-stone-900">{dayLabel(d.date)}</span>
                                    <span className="grid grid-cols-2 gap-2 sm:flex">
                                    {(['Matin', 'Après-midi'] as Slot[]).map(s => {
                                        const on = pick?.date === d.date && pick.slot === s;
                                        return (
                                            <button key={s} type="button" disabled={!d.slots[s]} onClick={() => setPick({ date: d.date, slot: s })}
                                                className={`h-11 sm:w-[7.5rem] rounded-xl border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                                                    on ? 'bg-[#E1567A] border-[#E1567A] text-white' : d.slots[s] ? 'bg-white border-stone-300 text-stone-800 hover:border-[#E1567A]' : 'bg-stone-50 border-stone-100 text-stone-300 line-through'
                                                }`}>
                                                {s === 'Matin' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}{s}
                                            </button>
                                        );
                                    })}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </section>

            <section className="space-y-2">
                <h2 className="text-sm font-semibold text-stone-700">Souhaitez-vous l’avance immédiate du crédit d’impôt ?</h2>
                <p className="text-sm text-stone-500">Avec l’avance immédiate, l’URSSAF règle directement la moitié : vous ne payez que 50 %.</p>
                <div className="grid grid-cols-2 gap-2">
                    {[true, false].map(v => (
                        <button key={String(v)} type="button" onClick={() => setAvance(v)}
                            className={`h-12 rounded-2xl border text-sm font-semibold ${avance === v ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-200'}`}>
                            {v ? 'Oui, je la souhaite' : 'Non, je paie en ligne'}
                        </button>
                    ))}
                </div>
            </section>

            <div className="sticky bottom-4 pt-2">
                <button type="button" disabled={!pick || avance === null || sending || data.readOnly} onClick={submit}
                    className="w-full h-14 rounded-full bg-[#E1567A] text-white text-base font-semibold shadow-lg shadow-rose-900/15 disabled:bg-stone-300 disabled:shadow-none flex items-center justify-center gap-2">
                    {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                    {pick ? `Réserver ${dayLabel(pick.date).toLowerCase()}, ${pick.slot.toLowerCase()}` : 'Choisissez un créneau'}
                </button>
                {hold && <button type="button" onClick={() => setChanging(false)} className="mt-3 w-full text-sm text-stone-500 underline">Garder mon créneau actuel</button>}
            </div>
        </>
    );
}
