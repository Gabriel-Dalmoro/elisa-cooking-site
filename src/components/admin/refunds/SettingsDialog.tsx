'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { inputCls, type Settings } from './shared';

/** Her details printed on the refund documents (signature, bank, payment terms). */
export function SettingsDialog({ settings, onClose, onSaved }: { settings: Settings; onClose: () => void; onSaved: () => void }) {
    const [s, setS] = useState(settings);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const field = (key: keyof Settings, label: string, placeholder = '') => (
        <label className="block space-y-1">
            <span className="text-xs font-semibold text-stone-600">{label}</span>
            <input value={s[key]} onChange={e => setS({ ...s, [key]: e.target.value })} placeholder={placeholder} className={inputCls} />
        </label>
    );
    const save = async () => {
        setBusy(true);
        setProblem(null);
        const res = await fetch('/api/admin/refunds', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: s }) });
        const d = await res.json().catch(() => ({}));
        if (res.ok) onSaved(); else { setProblem(d.error || 'Enregistrement impossible'); setBusy(false); }
    };
    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">Vos coordonnées sur les documents</DialogTitle>
                    <p className="t-meta text-left">Une seule fois : reprises sur chaque demande de remboursement.</p>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">{field('signatureName', 'Signature', 'Elisa Curtelin')}{field('phone', 'Téléphone')}</div>
                    {field('address', 'Adresse')}
                    {field('contactEmail', 'E-mail')}
                    <p className="t-label pt-2">Compte bancaire</p>
                    {field('legalName', 'Titulaire du compte')}
                    <div className="grid sm:grid-cols-[1fr_9rem] gap-3">{field('iban', 'IBAN')}{field('bic', 'BIC')}</div>
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Délai de paiement et retard</span>
                        <textarea value={s.terms} onChange={e => setS({ ...s, terms: e.target.value })} rows={6} className="w-full rounded-xl border border-stone-200 p-3 text-sm leading-relaxed focus:outline-none focus:border-[#E1567A]" />
                    </label>
                    <p className="t-meta">« - » au début d’une ligne = une puce · **texte** = en gras.</p>
                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}
                    <button type="button" disabled={busy} onClick={save} className="w-full h-12 rounded-full bg-stone-900 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
