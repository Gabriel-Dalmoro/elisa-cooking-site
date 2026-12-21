'use client';

import React, { useState } from 'react';
import { ChevronDown, Heart } from 'lucide-react';
import { heartKey, type PastWeekChoice } from '@/lib/hearts';

/** The ♥ button: on a dish of the menu, or in « Mes plats ». */
export function HeartButton({ name, hearted, onToggle, size = 'md' }: { name: string; hearted: boolean; onToggle: (name: string) => void; size?: 'sm' | 'md' }) {
    const box = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
    return (
        <button
            type="button"
            onClick={e => { e.stopPropagation(); onToggle(name); }}
            aria-pressed={hearted}
            aria-label={hearted ? `Retirer ${name} de mes plats préférés` : `J’adore ${name}`}
            className={`${box} shrink-0 rounded-full flex items-center justify-center transition-colors ${hearted ? 'text-[#E1567A] bg-rose-50' : 'text-stone-300 hover:text-[#E1567A] hover:bg-rose-50'}`}
        >
            <Heart className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} fill={hearted ? 'currentColor' : 'none'} />
        </button>
    );
}

/**
 * « Mes plats »: the dishes the client ♥, then what they chose in past weeks (folded away).
 * Nothing shows when there's nothing yet.
 */
export default function MyDishes({ hearts, history, isHearted, onToggle }: {
    hearts: string[];
    history: PastWeekChoice[];
    isHearted: (name: string) => boolean;
    onToggle: (name: string) => void;
}) {
    const [open, setOpen] = useState(false);
    if (hearts.length === 0 && history.length === 0) return null;
    return (
        <section className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200 shadow-sm text-left">
            <h2 className="font-serif font-semibold text-stone-900 text-lg flex items-center gap-2">
                <Heart className="w-5 h-5 text-[#E1567A]" fill="currentColor" /> Mes plats
            </h2>

            {hearts.length > 0 ? (
                <ul className="mt-3 divide-y divide-stone-100">
                    {hearts.map(name => (
                        <li key={heartKey(name)} className="flex items-center justify-between gap-3 py-1.5">
                            <span className="text-sm text-stone-800">{name}</span>
                            <HeartButton name={name} hearted onToggle={onToggle} size="sm" />
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-2 text-sm text-stone-500">Touchez le ♥ d’un plat que vous avez aimé : il sera gardé ici.</p>
            )}

            {history.length > 0 && (
                <div className="mt-4 border-t border-stone-100 pt-3">
                    <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
                        className="w-full flex items-center justify-between text-sm font-semibold text-stone-700 py-1">
                        Mes choix des semaines passées
                        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                        <div className="mt-2 space-y-4">
                            {history.map(week => (
                                <div key={week.weekStart}>
                                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{week.weekLabel}</p>
                                    <ul className="mt-1">
                                        {week.dishes.map((name, i) => (
                                            <li key={i} className="flex items-center justify-between gap-3">
                                                <span className="text-sm text-stone-800">{name}</span>
                                                <HeartButton name={name} hearted={isHearted(name)} onToggle={onToggle} size="sm" />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
