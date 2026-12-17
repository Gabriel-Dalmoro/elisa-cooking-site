'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Check, ChevronRight, Flame, Landmark, Loader2 } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import DetailsDialog from '@/components/admin/apres/DetailsDialog';
import { euros, type Refund, type Row } from '@/components/admin/refunds/shared';

type ListRow = Row & { dishes: number; toCheck: number };
interface Data {
    today: string; days: number; owner: boolean; groceries: boolean; testMode: boolean;
    missing: string[]; rows: ListRow[]; others: Refund[];
    guide: { week: string; label: string; dishes: number; toCheck: number } | null;
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
function when(iso: string, today: string) {
    if (iso === today) return 'Aujourd’hui';
    if (iso === addDays(today, -1)) return 'Hier';
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/** What's left for this session, in two or three words. Nothing left: a quiet tick. */
function nextStep(r: ListRow, groceries: boolean): { text: string; tone: 'amber' | 'rose' | 'stone' | 'done' } {
    if (r.toCheck > 0) return { text: r.toCheck === 1 ? '1 plat à vérifier' : `${r.toCheck} plats à vérifier`, tone: 'amber' };
    if (groceries && !r.refund) return { text: 'Ticket à ajouter', tone: 'rose' };
    if (groceries && r.refund && r.refund.status !== 'paid') return { text: `${euros(r.refund.total)} à recevoir`, tone: 'stone' };
    return { text: groceries ? 'Terminé' : 'Guide prêt', tone: 'done' };
}
const TONE = {
    amber: 'bg-amber-50 text-amber-800',
    rose: 'bg-rose-50 text-[#C94567]',
    stone: 'bg-stone-100 text-stone-700',
    done: 'text-emerald-700'
};

/**
 * « Après la séance »: the sessions of the last 7 days (older ones on demand). Each line says what
 * is left to do; tapping it opens the session, where everything is done step by step: the reheating
 * guide of the client's dishes, the grocery receipt, the PDFs to send, then « payé ».
 */
export default function Page() {
    return <Suspense fallback={null}><AfterSessions /></Suspense>;
}

function AfterSessions() {
    const params = useSearchParams();
    const router = useRouter();
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [details, setDetails] = useState(false);
    const { showToast, toastElement } = useToast();

    // Old links (?session=…): straight to that session
    const wanted = params.get('session');
    useEffect(() => { if (wanted) router.replace(`/admin/apres-seance/${encodeURIComponent(wanted)}`); }, [wanted, router]);

    const load = useCallback(async (days = 7) => {
        try {
            const res = await fetch(`/api/admin/apres-seance?days=${days}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { if (!wanted) load(); }, [load, wanted]);

    const older = async () => { setLoadingOlder(true); await load(60); setLoadingOlder(false); };

    const header = (meta?: string) => (
        <AdminPageHeader title="Après la séance" meta={meta}
            actionElement={data?.groceries ? (
                <button type="button" onClick={() => setDetails(true)} className="h-10 px-4 rounded-full bg-white border border-stone-200 text-sm font-semibold text-stone-700 hover:border-stone-300 flex items-center gap-2">
                    <Landmark className="w-4 h-4" /> Mes coordonnées
                </button>
            ) : undefined} />
    );

    if (!data) {
        return (
            <div className="min-h-screen bg-[#FAFAF9]">
                {header()}
                <div className="max-w-2xl mx-auto px-4">
                    {error ? <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-sm">{error}</div>
                        : <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                </div>
            </div>
        );
    }

    const { rows, groceries, today } = data;
    const left = rows.filter(r => nextStep(r, groceries).tone !== 'done' && nextStep(r, groceries).tone !== 'stone').length;
    const owed = rows.reduce((s, r) => s + (r.refund && r.refund.status !== 'paid' ? r.refund.total : 0), 0);
    const summary = rows.length === 0 ? undefined
        : [left === 0 ? 'Tout est prêt' : `${left} séance${left > 1 ? 's' : ''} à terminer`, owed > 0 ? `${euros(owed)} de courses à recevoir` : null].filter(Boolean).join(' · ');

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-12">
            {header(groceries ? 'Le guide de réchauffage et le remboursement des courses, pour chaque client.' : 'Le guide de réchauffage de chaque client.')}

            <div className="max-w-2xl mx-auto px-4 space-y-5">
                {groceries && data.missing.length > 0 && (
                    <button type="button" onClick={() => setDetails(true)} className="w-full text-left flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
                        <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" />
                        <span>Ajoutez une fois vos coordonnées bancaires : elles vont sur vos demandes de remboursement. <strong className="underline underline-offset-2">Ajouter</strong></span>
                    </button>
                )}

                {/* The whole week's guide, in one place: to read through and check before the sessions */}
                {data.guide && data.guide.dishes > 0 && (
                    <Link prefetch={false} href={`/admin/apres-seance/guide?week=${data.guide.week}`} className="flex items-center gap-4 rounded-2xl bg-white border border-stone-200 px-4 py-4 hover:border-stone-300 transition-colors">
                        <span className="w-11 h-11 rounded-xl bg-rose-50 text-[#E1567A] flex items-center justify-center shrink-0"><Flame className="w-5 h-5" /></span>
                        <span className="flex-1 min-w-0">
                            <span className="block text-[16px] font-semibold text-stone-900">Guide de réchauffage</span>
                            <span className={`block text-sm ${data.guide.toCheck > 0 ? 'text-amber-800 font-medium' : 'text-stone-500'}`}>
                                {data.guide.toCheck > 0 ? (data.guide.toCheck === 1 ? '1 plat à vérifier' : `${data.guide.toCheck} plats à vérifier`) : 'Tous les plats de la semaine sont prêts'}
                            </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
                    </Link>
                )}

                <h2 className="text-sm font-semibold text-stone-500 px-1 pt-2">{data.days > 7 ? 'Séances des deux derniers mois' : 'Séances des 7 derniers jours'}{summary ? ` · ${summary}` : ''}</h2>

                {rows.length === 0 ? (
                    <p className="text-[15px] text-stone-500 text-center py-10">Pas de séance {data.days > 7 ? 'ces deux derniers mois' : 'ces 7 derniers jours'}.</p>
                ) : (
                    <ul className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                        {rows.map(r => {
                            const step = nextStep(r, groceries);
                            return (
                                <li key={r.sessionId}>
                                    <Link prefetch={false} href={`/admin/apres-seance/${encodeURIComponent(r.sessionId)}`} className="flex items-center gap-3 px-4 py-4 hover:bg-stone-50 transition-colors">
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[16px] font-semibold text-stone-900 truncate">{r.clientName}</span>
                                            <span className="block text-sm text-stone-500">{when(r.sessionDate, today)}{r.timeSlot ? ` · ${r.timeSlot.toLowerCase()}` : ''}</span>
                                        </span>
                                        {step.tone === 'done'
                                            ? <span className={`shrink-0 text-sm font-semibold flex items-center gap-1 ${TONE.done}`}><Check className="w-4 h-4" /> {step.text}</span>
                                            : <span className={`shrink-0 text-xs font-semibold rounded-full px-2.5 py-1 ${TONE[step.tone]}`}>{step.text}</span>}
                                        <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}

                {data.days <= 7 ? (
                    <button type="button" disabled={loadingOlder} onClick={older} className="mx-auto flex items-center gap-2 h-11 px-5 rounded-full text-sm font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100">
                        {loadingOlder && <Loader2 className="w-4 h-4 animate-spin" />} Voir les séances plus anciennes
                    </button>
                ) : data.others.length > 0 && (
                    <section className="space-y-2 pt-2">
                        <h2 className="text-sm font-semibold text-stone-700 px-1">Remboursements dont la séance n’existe plus</h2>
                        <ul className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
                            {data.others.map(r => (
                                <li key={r.id}>
                                    <a href={`/api/admin/refunds/${r.id}/pdf`} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3.5 hover:bg-stone-50">
                                        <span className="flex-1 min-w-0 truncate text-[15px] text-stone-800">{r.clientName} · {when(r.sessionDate, today)}</span>
                                        <span className="text-sm font-semibold text-stone-700">{euros(r.total)}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            {details && <DetailsDialog onClose={() => setDetails(false)} onSaved={() => { setDetails(false); showToast('Coordonnées enregistrées', 'check'); load(data.days); }} />}
            {toastElement}
        </div>
    );
}
