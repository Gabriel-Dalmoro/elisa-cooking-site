'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Check, Loader2, MessageSquareHeart, X } from 'lucide-react';

/**
 * The quiet line at the bottom of every admin page while the app is being built: « Une idée,
 * un souci ? » opens a small box; the message goes straight to the person building the app,
 * with the page it was sent from.
 */
export default function FeedbackFooter() {
    const pathname = usePathname() || '';
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
    const [error, setError] = useState<string | null>(null);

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
            <footer className="print:hidden px-4 pt-10 pb-6 text-center text-xs text-stone-400">
                Cette app est en construction, on l’améliore chaque semaine.{' '}
                <button type="button" onClick={() => setOpen(true)} className="font-semibold text-stone-500 underline underline-offset-2 hover:text-[#E1567A]">
                    Une idée, un souci ? Dites-le-nous
                </button>
            </footer>

            {open && (
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-3 print:hidden" role="dialog" aria-modal="true" aria-label="Votre retour">
                    <button type="button" aria-label="Fermer" onClick={close} className="absolute inset-0 bg-stone-900/40" />
                    <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4">
                        <button type="button" onClick={close} aria-label="Fermer" className="absolute right-4 top-4 p-1.5 rounded-lg text-stone-400 hover:bg-stone-100"><X className="w-4 h-4" /></button>
                        {state === 'sent' ? (
                            <div className="text-center space-y-3 py-4">
                                <span className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Check className="w-6 h-6" /></span>
                                <p className="t-card-title">Merci !</p>
                                <p className="text-sm text-stone-600">Votre message est bien arrivé. On s’en occupe.</p>
                                <button type="button" onClick={close} className="h-10 px-5 rounded-full bg-stone-900 text-white text-sm font-semibold">Fermer</button>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center gap-3 pr-8">
                                    <span className="w-10 h-10 rounded-xl bg-rose-50 text-[#E1567A] flex items-center justify-center shrink-0"><MessageSquareHeart className="w-5 h-5" /></span>
                                    <div>
                                        <p className="t-card-title">Une idée, un souci ?</p>
                                        <p className="t-meta">Quelque chose ne marche pas, ou vous rêvez d’une fonction : dites-le simplement.</p>
                                    </div>
                                </div>
                                <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} autoFocus maxLength={5000}
                                    placeholder="Par exemple : sur mon téléphone, le bouton … ne fonctionne pas."
                                    className="w-full rounded-2xl border border-stone-200 p-3 text-[15px] focus:outline-none focus:border-[#E1567A] resize-none" />
                                <p className="t-meta">Page : {pathname}</p>
                                {error && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{error}</p>}
                                <button type="button" onClick={send} disabled={!message.trim() || state === 'sending'}
                                    className="w-full h-11 rounded-full bg-[#E1567A] text-white text-sm font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                                    {state === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />} Envoyer
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
