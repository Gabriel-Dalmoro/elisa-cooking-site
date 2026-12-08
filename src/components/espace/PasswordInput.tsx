'use client';

import { useState } from 'react';

/** A password box with « Afficher / Masquer » (easier on a phone than typing blind). */
export default function PasswordInput({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={e => onChange(e.target.value)}
                autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={invalid || undefined}
                className="h-[54px] w-full rounded-2xl border border-stone-300 bg-white pl-4 pr-24 text-[17px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C94567]" />
            <button type="button" onClick={() => setShow(s => !s)} aria-controls={id}
                className="absolute right-1.5 top-1.5 h-[42px] px-3 text-sm font-semibold text-stone-600">{show ? 'Masquer' : 'Afficher'}</button>
        </div>
    );
}
