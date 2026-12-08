'use client';

import { useState } from 'react';
import { Brand, buttonClass, ghostButtonClass } from './Frame';
import PasswordInput from './PasswordInput';

/**
 * « Mon espace » sign-in: e-mail + password, « Mot de passe oublié ? » (a link by e-mail), and on
 * previews a client picker to look at their space. No sign-up: the chef invites each client.
 */
type Step = 'login' | 'forgot' | 'sent';

export default function LoginForm({ next, previewClients }: { next: string; previewClients: { id: string; name: string }[] | null }) {
    const [step, setStep] = useState<Step>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const call = async (body: object) => {
        const res = await fetch('/api/espace/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, data };
    };

    const login = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        const r = await call({ action: 'login', email, password }).catch(() => ({ ok: false, data: { error: 'Pas de connexion internet ?' } }));
        if (r.ok) { window.location.href = next; return; }
        setError(r.data.error || 'Connexion impossible'); setBusy(false);
    };

    const forgot = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        await call({ action: 'forgot', email }).catch(() => undefined);
        setBusy(false); setStep('sent');
    };

    const viewAs = async (id: string) => {
        if (!id) return;
        const r = await call({ action: 'preview-as', clientId: id });
        if (r.ok) window.location.href = next;
    };

    const T: Record<Step, [string, string]> = {
        login: ['Mon espace', 'Vos plats, vos coups de cœur et vos séances, au même endroit.'],
        forgot: ['Mot de passe oublié', 'Indiquez votre e-mail : vous recevrez un lien pour en choisir un nouveau.'],
        sent: ['Regardez vos e-mails', email]
    };
    const input = 'h-[54px] w-full rounded-2xl border border-stone-300 bg-white px-4 text-[17px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C94567]';

    return (
        <div className="mx-auto max-w-md min-h-dvh px-7 pt-14 pb-8 flex flex-col gap-7">
            <div className="flex flex-col items-center gap-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon.png" alt="" width={64} height={64} className="rounded-2xl" />
                <Brand className="text-lg" />
                <h1 className="font-serif text-[30px] font-semibold leading-tight">{T[step][0]}</h1>
                <p className="text-[15px] text-stone-600 leading-relaxed">{T[step][1]}</p>
            </div>

            {step === 'login' && (
                <form onSubmit={login} className="flex flex-col gap-2.5">
                    <label htmlFor="email" className="text-sm font-semibold">E-mail</label>
                    <input id="email" type="email" autoComplete="username" inputMode="email" required value={email} onChange={e => setEmail(e.target.value)} className={input} />
                    <div className="flex items-baseline justify-between mt-2">
                        <label htmlFor="password" className="text-sm font-semibold">Mot de passe</label>
                        <button type="button" onClick={() => { setStep('forgot'); setError(null); }} className="text-sm font-semibold text-[#C94567] py-1.5">Mot de passe oublié ?</button>
                    </div>
                    <PasswordInput id="password" autoComplete="current-password" value={password} onChange={setPassword} />
                    {error && <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
                    <button type="submit" disabled={busy || !email || !password} className={`${buttonClass} mt-3`}>{busy ? 'Connexion…' : 'Se connecter'}</button>
                    <p className="text-[13px] text-stone-500 text-center mt-1">Vous restez connecté sur cet appareil.</p>
                </form>
            )}

            {step === 'forgot' && (
                <form onSubmit={forgot} className="flex flex-col gap-2.5">
                    <label htmlFor="email2" className="text-sm font-semibold">Votre e-mail</label>
                    <input id="email2" type="email" autoComplete="email" inputMode="email" required value={email} onChange={e => setEmail(e.target.value)} className={input} />
                    <button type="submit" disabled={busy || !email} className={`${buttonClass} mt-3`}>{busy ? 'Envoi…' : 'Recevoir un lien'}</button>
                    <button type="button" onClick={() => setStep('login')} className="text-sm font-semibold text-stone-600 py-2.5">Retour à la connexion</button>
                </form>
            )}

            {step === 'sent' && (
                <div className="flex flex-col gap-3">
                    <p className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-4 text-[15px] leading-relaxed">
                        Si un compte existe pour cette adresse, un e-mail vient de partir. Le lien est valable 1 heure. Pensez à regarder dans les indésirables.
                    </p>
                    <button type="button" onClick={() => setStep('login')} className={ghostButtonClass}>Retour à la connexion</button>
                </div>
            )}

            {previewClients && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col gap-2">
                    <label htmlFor="as" className="text-sm font-bold text-amber-900">Aperçu : voir l’espace d’un client</label>
                    <select id="as" defaultValue="" onChange={e => viewAs(e.target.value)} className="h-12 rounded-xl border border-amber-300 bg-white px-3 text-[15px]">
                        <option value="" disabled>Choisir un client…</option>
                        {previewClients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <p className="text-xs text-amber-800">Seulement sur les aperçus. Rien n’est enregistré.</p>
                </div>
            )}

            <p className="mt-auto text-[13px] text-stone-500 text-center leading-relaxed">Pas encore de compte ? Il est créé par votre cheffe : vous recevez un e-mail de bienvenue.</p>
        </div>
    );
}
