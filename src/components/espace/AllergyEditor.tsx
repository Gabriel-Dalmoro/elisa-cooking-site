'use client';

import { Lock } from 'lucide-react';
import { allergyOptions } from '@/lib/allergies';
import CustomAllergyInput from '@/components/CustomAllergyInput';

/**
 * Allergies (tap to add) and « à éviter ». Allergies already on file are locked: only the chef
 * can remove one (health safety). Used in « Choisir mes plats » and « Mon compte ».
 */
export default function AllergyEditor({ allergies, locked, dislikes, cook, onAllergies, onDislikes }: {
    allergies: string[]; locked: string[]; dislikes: string; cook: string;
    onAllergies: (a: string[]) => void; onDislikes: (d: string) => void;
}) {
    const toggle = (tag: string) => {
        if (locked.includes(tag)) return;
        onAllergies(allergies.includes(tag) ? allergies.filter(t => t !== tag) : [...allergies, tag]);
    };
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
                {allergyOptions(locked, allergies).map(item => {
                    const on = allergies.includes(item);
                    const isLocked = locked.includes(item);
                    return (
                        <button key={item} type="button" onClick={() => toggle(item)} aria-pressed={on} disabled={isLocked}
                            className={`min-h-11 px-4 rounded-full border text-[15px] font-semibold inline-flex items-center gap-1.5 ${on ? 'bg-red-50 border-red-300 text-red-800' : 'bg-white border-stone-300 text-stone-700'} ${isLocked ? 'cursor-default' : ''}`}>
                            {item}{isLocked ? <Lock className="w-3.5 h-3.5" aria-label="enregistrée" /> : on ? ' ✓' : ''}
                        </button>
                    );
                })}
            </div>
            <CustomAllergyInput existing={allergies} onAdd={tag => onAllergies([...allergies, tag])} />
            {locked.length > 0 && (
                <p className="text-[13px] text-stone-500 flex items-start gap-1.5"><Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />Pour retirer une allergie déjà enregistrée, écrivez à {cook}.</p>
            )}
            <label htmlFor="dislikes" className="text-sm font-semibold mt-1">Ce que vous n’aimez pas</label>
            <input id="dislikes" type="text" value={dislikes} onChange={e => onDislikes(e.target.value)} maxLength={500} placeholder="Ex : pas de coriandre, peu d’oignons"
                className="h-12 w-full rounded-2xl border border-stone-300 bg-white px-4 text-[16px] focus:outline-none focus:ring-2 focus:ring-[#C94567]" />
        </div>
    );
}
