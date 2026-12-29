'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, ExternalLink, Loader2 } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useStaff } from '@/components/admin/StaffContext';
import { ApproveAll, DishList, WeekNote, type Dish, type Note } from '@/components/admin/apres/DishGuide';

interface Data { weekStart: string; weekLabel: string; prevWeek: string; nextWeek: string; week: Note; closing: string; dishes: Dish[] }

/**
 * The reheating guide of the whole week, in one place: every dish of the menu (and its diet
 * versions), to read through and check before the sessions. Same list as in each session, so
 * there is one way to do it. Each client then gets the guide of their own dishes.
 */
export default function Page() {
    return <Suspense fallback={null}><WeekGuide /></Suspense>;
}

function WeekGuide() {
    const params = useSearchParams();
    const router = useRouter();
    const { role } = useStaff();
    const week = params.get('week');
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { showToast, toastElement } = useToast();

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/admin/guide${week ? `?week=${week}` : ''}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, [week]);
    useEffect(() => { load(); }, [load]);

    const go = (w: string) => { setData(null); router.replace(`/admin/apres-seance/guide?week=${w}`, { scroll: false }); };
    const save = async (body: object, message: string) => {
        const res = await fetch('/api/admin/guide', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const r = await res.json().catch(() => ({}));
        if (!res.ok) { showToast(r.error || 'Enregistrement impossible', 'error'); return false; }
        showToast(message, 'check');
        await load();
        return true;
    };
    const saveDish = (d: Dish) => save({ dish: { name: d.name, card: { methods: d.methods, fridgeText: d.fridgeText, freezable: d.freezable, freezeText: d.freezeText, warning: d.warning } } }, `« ${d.name} » est prêt`);
    const previousNote = async (): Promise<Note | null> => {
        if (!data) return null;
        const r = await fetch(`/api/admin/guide?week=${data.prevWeek}`, { cache: 'no-store' }).then(x => x.json()).catch(() => null);
        if (!r?.week?.tips?.length) { showToast('Pas de conseil la semaine dernière : écrivez-en un nouveau.', 'error'); return null; }
        return r.week;
    };

    const toCheck = data?.dishes.filter(d => d.source === 'template').length || 0;

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-16">
            <AdminPageHeader title="Guide de réchauffage" backHref="/admin/apres-seance" backLabel="Après la séance"
                actionElement={data && data.dishes.length > 0 ? (
                    <a href={`/api/admin/guide/pdf?week=${data.weekStart}`} target="_blank" rel="noreferrer" className="h-10 px-4 rounded-full bg-white border border-stone-200 text-sm font-semibold text-stone-700 hover:border-stone-300 flex items-center gap-2">
                        <ExternalLink className="w-4 h-4" /> Voir le PDF
                    </a>
                ) : undefined} />

            <div className="max-w-2xl mx-auto px-4 space-y-5">
                {/* Which week: the only choice on the page */}
                <div className="flex items-center justify-between">
                    <button type="button" aria-label="Semaine précédente" onClick={() => data && go(data.prevWeek)} className="w-11 h-11 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronLeft className="w-5 h-5" /></button>
                    <span className="font-serif text-lg font-semibold text-stone-900">{data?.weekLabel || ' '}</span>
                    <button type="button" aria-label="Semaine suivante" onClick={() => data && go(data.nextWeek)} className="w-11 h-11 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100"><ChevronRight className="w-5 h-5" /></button>
                </div>

                {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-sm">{error}</div>}
                {!data && !error && <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}

                {data && (data.dishes.length === 0 ? (
                    <p className="text-[15px] text-stone-500 text-center py-10">Pas encore de menu pour cette semaine.</p>
                ) : (
                    <>
                        <p className="text-[15px] text-stone-600">
                            {toCheck === 0
                                ? `Les ${data.dishes.length} plats du menu sont prêts. Chaque client reçoit le guide de ses propres plats.`
                                : `${toCheck === 1 ? '1 nouveau plat' : `${toCheck} nouveaux plats`} à vérifier. Validez tout, ou touchez un plat pour le lire et le modifier.`}
                        </p>
                        {toCheck > 0 && <ApproveAll onApprove={() => save({ approveWeek: data?.weekStart }, 'Tout le menu est validé')} />}
                        <DishList key={`${data.weekStart}-${toCheck === 0}`} dishes={data.dishes} onSave={saveDish} />
                        {role === 'owner' && (
                            <div className="pt-2">
                                <WeekNote weekStart={data.weekStart} note={data.week} closing={data.closing} onSave={save} onLoadPrevious={previousNote} />
                            </div>
                        )}
                    </>
                ))}
            </div>
            {toastElement}
        </div>
    );
}
