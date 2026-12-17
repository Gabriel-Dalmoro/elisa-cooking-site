'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { inputCls } from '@/components/admin/refunds/shared';
import { BRAND } from '@/lib/brand/tokens';

interface Details { signatureName: string; legalName: string; phone: string; contactEmail: string; address: string; iban: string; bic: string; terms?: string }

/**
 * « Mes coordonnées »: filled once, printed on each refund request. A chef's own name and bank
 * (they advanced the groceries), on a document that stays in the business's brand.
 */
export default function DetailsDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const [d, setD] = useState<Details | null>(null);
    const [owner, setOwner] = useState(false);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    useEffect(() => {
        fetch('/api/admin/apres-seance/coordonnees', { cache: 'no-store' }).then(r => r.json()).then(r => {
            setOwner(Boolean(r.owner));
            setD({ signatureName: '', legalName: '', phone: '', contactEmail: '', address: '', iban: '', bic: '', ...(r.details || {}) });
        }).catch(() => setProblem('Chargement impossible'));
    }, []);

    const input = (key: keyof Details, label: string, placeholder = '') => (
        <label className="block space-y-1">
            <span className="text-xs font-semibold text-stone-600">{label}</span>
            <input value={d?.[key] || ''} onChange={e => setD(v => (v ? { ...v, [key]: e.target.value } : v))} placeholder={placeholder} className={inputCls} />
        </label>
    );
    const save = async () => {
        setBusy(true);
        setProblem(null);
        const res = await fetch('/api/admin/apres-seance/coordonnees', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ details: d }) });
        const r = await res.json().catch(() => ({}));
        if (res.ok) onSaved(); else { setProblem(r.error || 'Enregistrement impossible'); setBusy(false); }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="font-serif text-xl text-left">Mes coordonnées</DialogTitle>
                    <p className="text-sm text-stone-500 text-left">
                        Une seule fois. Elles vont sur vos demandes de remboursement{owner ? '' : `, sous le nom ${BRAND.name}`}, pour que le client vous rembourse.
                    </p>
                </DialogHeader>
                {!d ? (
                    <div className="flex justify-center py-10 text-stone-400">{problem || <Loader2 className="w-6 h-6 animate-spin" />}</div>
                ) : (
                    <div className="space-y-3">
                        <div className="grid sm:grid-cols-2 gap-3">{input('signatureName', 'Votre nom (signature)', 'Lucas Martin')}{input('phone', 'Téléphone')}</div>
                        {input('contactEmail', 'E-mail')}
                        <p className="text-sm font-semibold text-stone-900 pt-2">Votre compte bancaire</p>
                        {input('legalName', 'Titulaire du compte', 'Comme sur votre RIB')}
                        <div className="grid sm:grid-cols-[1fr_9rem] gap-3">{input('iban', 'IBAN')}{input('bic', 'BIC')}</div>
                        {owner && (
                            <details className="pt-1">
                                <summary className="text-sm font-semibold text-stone-600 cursor-pointer">Adresse et délai de paiement</summary>
                                <div className="space-y-3 pt-3">
                                    {input('address', 'Adresse')}
                                    <label className="block space-y-1">
                                        <span className="text-xs font-semibold text-stone-600">Délai de paiement et retard (pour toute l’équipe)</span>
                                        <textarea value={d.terms || ''} onChange={e => setD({ ...d, terms: e.target.value })} rows={6} className="w-full rounded-xl border border-stone-200 p-3 text-sm leading-relaxed focus:outline-none focus:border-stone-500" />
                                    </label>
                                    <p className="text-xs text-stone-500">« - » au début d’une ligne = une puce · **texte** = en gras.</p>
                                </div>
                            </details>
                        )}
                        {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}
                        <button type="button" disabled={busy} onClick={save} className="w-full h-12 rounded-full bg-stone-900 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer
                        </button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
