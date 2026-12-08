'use client';

import { useState } from 'react';
import { buttonClass } from './Frame';
import PasswordInput from './PasswordInput';

const MIN = 8;

export default function SetPasswordForm({ token, email, welcome }: { token: string; email: string; welcome: boolean }) {
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const short = password.length > 0 && password.length < MIN;

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password.length < MIN) return;
        setBusy(true); setError(null);
        const res = await fetch('/api/espace/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-password', token, password }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : { error: 'Pas de connexion internet ?' };
        if (res?.ok) { window.location.href = '/espace'; return; }
        setError(data.error || 'Enregistrement impossible. Réessayez.'); setBusy(false);
    };

    return (
        <form onSubmit={save} className="flex flex-col gap-2.5">
            <label htmlFor="email" className="text-sm font-semibold">E-mail</label>
            {/* Shown for the password manager, not editable */}
            <input id="email" type="email" autoComplete="username" value={email} readOnly className="h-[54px] w-full rounded-2xl border border-stone-200 bg-stone-100 px-4 text-[17px] text-stone-600" />
            <label htmlFor="password" className="text-sm font-semibold mt-2">{welcome ? 'Mot de passe' : 'Nouveau mot de passe'}</label>
            <PasswordInput id="password" autoComplete="new-password" value={password} onChange={setPassword} invalid={short} />
            <p className={`text-[13px] ${short ? 'text-amber-700 font-semibold' : 'text-stone-500'}`}>Au moins {MIN} caractères.</p>
            {error && <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>}
            <button type="submit" disabled={busy || password.length < MIN} className={`${buttonClass} mt-3`}>{busy ? 'Enregistrement…' : welcome ? 'Ouvrir mon espace' : 'Enregistrer'}</button>
        </form>
    );
}
