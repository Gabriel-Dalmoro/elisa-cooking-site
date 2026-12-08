'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound } from 'lucide-react';

/**
 * In a client's file (owner): their « Mon espace » access. Invite → the client gets a welcome
 * e-mail to choose a password; the link can also be copied for WhatsApp. Once they're in, their
 * old /choisir link sends them to sign in.
 */
interface Status { state: 'none' | 'invited' | 'active'; email: string | null; invitedAt: string | null; activatedAt: string | null; lastLoginAt: string | null }

const day = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }) : '';

export default function ClientSpaceAccess({ clientId, hasEmail }: { clientId: string; hasEmail: boolean }) {
    const [status, setStatus] = useState<Status | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [link, setLink] = useState<{ url: string; note: string } | null>(null);
    const [copied, setCopied] = useState(false);
    const [confirmRevoke, setConfirmRevoke] = useState(false);

    const load = useCallback(async () => {
        const res = await fetch(`/api/admin/clients/${clientId}/espace`).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        if (res?.ok) setStatus(data); else setError(data.error || 'Statut indisponible');
    }, [clientId]);
    useEffect(() => { load(); }, [load]);

    const act = async (action: 'invite' | 'revoke') => {
        setBusy(true); setError(null); setConfirmRevoke(false);
        const res = await fetch(`/api/admin/clients/${clientId}/espace`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => null);
        const data = res ? await res.json().catch(() => ({})) : {};
        if (res?.ok) {
            setStatus(data.status);
            if (action === 'invite') {
                const how = data.sent?.how;
                setLink({ url: data.url, note: how === 'gmail' || how === 'resend' ? `E-mail envoyé à ${data.email}.` : how === 'test' ? 'Aperçu : l’e-mail n’est pas parti (visible dans E-mails).' : 'L’e-mail n’est pas parti : envoyez ce lien par WhatsApp.' });
            } else setLink(null);
        } else setError(data.error || 'Action impossible');
        setBusy(false);
    };

    const copy = async () => {
        if (!link) return;
        await navigator.clipboard.writeText(link.url).catch(() => undefined);
        setCopied(true); setTimeout(() => setCopied(false), 2000);
    };

    const pill = !status ? null
        : status.state === 'active' ? <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5">Actif{status.lastLoginAt ? ` · vu le ${day(status.lastLoginAt)}` : ''}</span>
        : status.state === 'invited' ? <span className="text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-full px-2 py-0.5">Invité le {day(status.invitedAt)}</span>
        : <span className="text-[11px] font-bold bg-stone-100 text-stone-600 rounded-full px-2 py-0.5">Pas encore invité</span>;

    return (
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-stone-800 flex items-center gap-1.5"><KeyRound className="w-4 h-4 text-[#E1567A]" />Mon espace (accès client)</span>
                {pill}
            </div>
            {!hasEmail && <p className="text-stone-600">Ajoutez l’e-mail du client (et enregistrez) pour l’inviter.</p>}
            {hasEmail && status && (
                <div className="flex flex-wrap gap-2">
                    {status.state !== 'active' && (
                        <button type="button" disabled={busy} onClick={() => act('invite')} className="h-9 px-3.5 rounded-full bg-[#E1567A] hover:bg-[#c94567] text-white font-bold disabled:opacity-60">
                            {busy ? '…' : status.state === 'invited' ? 'Renvoyer l’invitation' : 'Inviter'}
                        </button>
                    )}
                    {status.state !== 'none' && !confirmRevoke && (
                        <button type="button" disabled={busy} onClick={() => setConfirmRevoke(true)} className="h-9 px-3.5 rounded-full border border-stone-300 bg-white font-semibold text-stone-700">Retirer l’accès</button>
                    )}
                    {confirmRevoke && (
                        <span className="flex items-center gap-2">
                            <span className="text-stone-700">Le client ne pourra plus se connecter.</span>
                            <button type="button" onClick={() => act('revoke')} className="h-9 px-3 rounded-full bg-red-600 text-white font-bold">Confirmer</button>
                            <button type="button" onClick={() => setConfirmRevoke(false)} className="h-9 px-3 rounded-full border border-stone-300 bg-white font-semibold">Annuler</button>
                        </span>
                    )}
                </div>
            )}
            {status?.state === 'active' && <p className="text-stone-500">Mot de passe oublié ? Le client le change lui-même depuis la page de connexion.</p>}
            {link && (
                <div className="space-y-1.5">
                    <p className="text-stone-700 font-semibold">{link.note} Lien valable 7 jours :</p>
                    <div className="flex gap-1.5">
                        <input readOnly value={link.url} onFocus={e => e.currentTarget.select()} className="flex-1 min-w-0 p-2 rounded-lg border border-stone-300 bg-white text-[11px]" />
                        <button type="button" onClick={copy} className="h-9 px-3 rounded-lg border border-stone-300 bg-white font-semibold flex items-center gap-1">{copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}{copied ? 'Copié' : 'Copier'}</button>
                    </div>
                </div>
            )}
            {error && <p role="alert" className="text-red-700 font-semibold">{error}</p>}
        </div>
    );
}
