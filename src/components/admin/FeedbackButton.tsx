'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Check, Loader2, MessageSquareHeart, X } from 'lucide-react';

const HINT_KEY = 'feedback-hint-seen';

/**
 * Always there, bottom right of every admin page: « Une idée, un souci ? ». While the app is being
 * built, Elisa and the chefs tell Gabriel directly what doesn't work or what they'd like; the
 * message arrives with the page it was sent from. The first time, a small bubble says what it's for.
 * Pages with their own bar at the bottom lift it with the CSS variable --fab-lift.
 */
export default function FeedbackButton() {
    const pathname = usePathname() || '';
    const [open, setOpen] = useState(false);
    const [hint, setHint] = useState(false);
    const [message, setMessage] = useState('');
    const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        try { if (!localStorage.getItem(HINT_KEY)) setHint(true); } catch { /* private mode */ }
    }, []);
    const hideHint = () => { setHint(false); try { localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode */ } };

    const openBox = () => { hideHint(); setOpen(true); };
    const close = () => { setOpen(false); setError(null); if (state === 'sent') { setState('idle'); setMessage(''); } };

    const send = async () => {
        if (!message.trim()) return;
        setState('sending');
        setError(null);
        try {
            const res = await fetch('/api/admin/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message, page: pathname + (typeof window !== 'undefined' ? window.location.search : '') })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Message non envoyé');
            setState('sent');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Message non envoyé');
            setState('idle');
        }
    };

    return (
        <>
            {/* Phone: above the bottom bar · Computer: bottom right */}
            <div className="fixed z-40 right-3 bottom-[calc(5rem+env(safe-area-inset-bottom)+var(--fab-lift,0px))] lg:right-6 lg:bottom-[calc(1.5rem+var(--fab-lift,0px))] print:hidden flex flex-col items-end gap-2">
                {hint && !open && (
                    <div className="relative max-w-[15rem] rounded-2xl bg-stone-900 text-white text-sm leading-snug px-4 py-3 shadow-xl animate-in fade-in slide-in-from-bottom-2">
                        <button type="button" onClick={hideHint} aria-label="Fermer" className="absolute top-1.5 right-1.5 p-1 rounded-full text-stone-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
                        <p className="pr-4">Je construis l’app pour vous : une idée, un souci, même petit ? Écrivez-moi ici.</p>
                        <span className="absolute -bottom-1.5 right-6 w-3 h-3 rotate-45 bg-stone-900" />
                    </div>
                )}
                <button type="button" onClick={openBox} aria-label="Une idée, un souci ? Écrivez-moi"
                    className="group h-12 lg:h-11 rounded-full bg-[#E1567A] text-white shadow-lg shadow-rose-900/25 ring-4 ring-white/70 flex items-center gap-2 px-3.5 lg:px-4 hover:bg-[#c94567] transition-colors">
                    <MessageSquareHeart className="w-5 h-5 shrink-0" />
                    <span className="hidden lg:inline text-sm font-semibold">Une idée, un souci ?</span>
                </button>
            </div>

            {open && (
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-3 print:hidden" role="dialog" aria-modal="true" aria-label="Votre retour">
                    <button type="button" aria-label="Fermer" onClick={close} className="absolute inset-0 bg-stone-900/40" />
                    <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4">
                        <button type="button" onClick={close} aria-label="Fermer" className="absolute right-4 top-4 p-1.5 rounded-lg text-stone-400 hover:bg-stone-100"><X className="w-4 h-4" /></button>
                        {state === 'sent' ? (
                            <div className="text-center space-y-3 py-4">
                                <span className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Check className="w-6 h-6" /></span>
                                <p className="t-card-title">Merci !</p>
                                <p className="text-sm text-stone-600">J’ai bien reçu votre message, je m’en occupe.</p>
                                <button type="button" onClick={close} className="h-10 px-5 rounded-full bg-stone-900 text-white text-sm font-semibold">Fermer</button>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center gap-3 pr-8">
                                    <span className="w-10 h-10 rounded-xl bg-rose-50 text-[#E1567A] flex items-center justify-center shrink-0"><MessageSquareHeart className="w-5 h-5" /></span>
                                    <div>
                                        <p className="t-card-title">Une idée, un souci ?</p>
                                        <p className="t-meta">Quelque chose ne marche pas, ou vous rêvez d’une fonction : dites-le-moi simplement. Je lis tout et j’améliore l’app chaque semaine.</p>
                                    </div>
                                </div>
                                <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} autoFocus maxLength={5000}
                                    placeholder="Par exemple : sur mon téléphone, le bouton … ne fonctionne pas."
                                    className="w-full rounded-2xl border border-stone-200 p-3 text-[15px] focus:outline-none focus:border-[#E1567A] resize-none" />
                                <p className="t-meta">Page : {pathname}</p>
                                {error && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{error}</p>}
                                <button type="button" onClick={send} disabled={!message.trim() || state === 'sending'}
                                    className="w-full h-11 rounded-full bg-[#E1567A] text-white text-sm font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                                    {state === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />} M’envoyer le message
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
