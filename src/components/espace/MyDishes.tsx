'use client';

import { useMemo, useState } from 'react';
import { Utensils } from 'lucide-react';
import RateButtons, { type Rating } from './RateButtons';
import { Card } from './Frame';
import type { PastWeek } from '@/lib/clientSpace/dishes';

/** « Mes plats »: every dish cooked at home, newest first, with ♥ / « pas pour moi » to set or change. */
type Filter = 'all' | 'love' | 'nope';

export default function MyDishes({ weeks, ratings: initial }: { weeks: PastWeek[]; ratings: Record<string, 'love' | 'nope'> }) {
    const [ratings, setRatings] = useState(initial);
    const [filter, setFilter] = useState<Filter>('all');
    const loves = Object.values(ratings).filter(r => r === 'love').length;
    const nopes = Object.values(ratings).filter(r => r === 'nope').length;

    const shown = useMemo(() => weeks
        .map(w => ({ ...w, dishes: w.dishes.filter(d => filter === 'all' || ratings[d.key] === filter) }))
        .filter(w => w.dishes.length), [weeks, ratings, filter]);
    // In a filtered list, a dish cooked several times shows once (its latest time)
    const seen = new Set<string>();

    const setOne = (key: string, r: Rating) => setRatings(p => {
        const n = { ...p };
        if (r) n[key] = r; else delete n[key];
        return n;
    });

    const chips: [Filter, string][] = [['all', 'Tous'], ['love', `♥ Coups de cœur${loves ? ` (${loves})` : ''}`], ['nope', `Pas pour moi${nopes ? ` (${nopes})` : ''}`]];

    return (
        <>
            <div className="px-1 flex flex-col gap-1">
                <h1 className="font-serif text-[30px] font-semibold leading-tight">Mes plats</h1>
                <p className="text-[15px] text-stone-600">Tout ce qui a été cuisiné chez vous. Vos ♥ aident à composer vos prochains menus.</p>
            </div>
            <div role="tablist" className="flex flex-wrap gap-2">
                {chips.map(([f, label]) => (
                    <button key={f} role="tab" aria-selected={filter === f} type="button" onClick={() => setFilter(f)}
                        className={`h-11 px-4 rounded-full border text-[14px] font-semibold whitespace-nowrap shrink-0 ${filter === f ? 'bg-stone-900 border-stone-900 text-white' : 'bg-white border-stone-300 text-stone-700'}`}>{label}</button>
                ))}
            </div>

            {weeks.length === 0 && (
                <Card className="flex flex-col items-center text-center gap-2 py-8">
                    <Utensils className="w-8 h-8 text-[#C94567]" />
                    <p className="font-serif text-[20px] font-semibold">Pas encore de plats</p>
                    <p className="text-[15px] text-stone-600">Après votre première séance, vos plats s’affichent ici.</p>
                </Card>
            )}
            {weeks.length > 0 && shown.length === 0 && (
                <p className="text-[15px] text-stone-600 px-1 py-6 text-center">{filter === 'love' ? 'Pas encore de coup de cœur. Touchez ♥ sur un plat que vous avez aimé.' : 'Aucun plat dans cette liste.'}</p>
            )}

            {shown.map(w => {
                const dishes = filter === 'all' ? w.dishes : w.dishes.filter(d => !seen.has(d.key) && seen.add(d.key));
                if (!dishes.length) return null;
                return (
                    <Card key={w.weekStart} className="flex flex-col">
                        <p className="text-[12px] font-bold uppercase tracking-wide text-stone-500">{w.label}</p>
                        <ul className="flex flex-col divide-y divide-stone-100">
                            {dishes.map(d => (
                                <li key={d.key + w.weekStart} className="py-3 flex items-center gap-3">
                                    <span className="flex-1 min-w-0 text-[16px] font-semibold leading-snug">
                                        {d.name}{d.custom && <span className="block text-[12px] font-bold uppercase tracking-wide text-[#A8385A]">Sur mesure</span>}
                                    </span>
                                    <RateButtons key={ratings[d.key] || 'none'} dishName={d.name} initial={ratings[d.key] || null} compact onChange={r => setOne(d.key, r)} />
                                </li>
                            ))}
                        </ul>
                    </Card>
                );
            })}
        </>
    );
}
