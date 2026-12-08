'use client';

import { useState } from 'react';
import { Heart, ThumbsDown } from 'lucide-react';

export type Rating = 'love' | 'nope' | null;

/** ♥ « J'adore » / « Pas pour moi »: one tap, tap again to undo. Saved at once. */
export default function RateButtons({ dishName, initial, compact = false, onChange }: { dishName: string; initial: Rating; compact?: boolean; onChange?: (r: Rating) => void }) {
    const [rating, setRating] = useState<Rating>(initial);
    const [failed, setFailed] = useState(false);

    const set = async (next: Rating) => {
        const value = rating === next ? null : next;
        const before = rating;
        setRating(value); setFailed(false); onChange?.(value);
        const res = await fetch('/api/espace/rating', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dishName, rating: value }) }).catch(() => null);
        if (!res || !res.ok) { setRating(before); setFailed(true); onChange?.(before); }
    };

    const base = `inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold transition-colors ${compact ? 'h-11 min-w-11 px-3 text-sm' : 'h-11 px-4 text-sm'}`;
    return (
        <div className="flex items-center gap-2">
            <button type="button" onClick={() => set('love')} aria-pressed={rating === 'love'} aria-label={compact ? 'J’adore' : undefined}
                className={`${base} ${rating === 'love' ? 'bg-[#C94567] border-[#C94567] text-white' : 'bg-white border-stone-300 text-stone-700 hover:border-rose-300'}`}>
                <Heart className="w-4 h-4" fill={rating === 'love' ? 'currentColor' : 'none'} />{!compact && 'J’adore'}
            </button>
            <button type="button" onClick={() => set('nope')} aria-pressed={rating === 'nope'} aria-label={compact ? 'Pas pour moi' : undefined}
                className={`${base} ${rating === 'nope' ? 'bg-stone-800 border-stone-800 text-white' : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'}`}>
                <ThumbsDown className="w-4 h-4" />{!compact && 'Pas pour moi'}
            </button>
            {failed && <span role="alert" className="text-xs font-semibold text-red-700">Pas enregistré</span>}
        </div>
    );
}
