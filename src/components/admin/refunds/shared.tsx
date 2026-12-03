'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';

/** What the Remboursements page and its dialogs share: types, formatting, small pieces. */

export type Status = 'draft' | 'sent' | 'paid';
export interface Receipt { id: string; shop: string; amount: number; hasPhoto: boolean }
export interface Refund {
    id: string; sessionId: string | null; clientName: string; clientEmail: string; sessionDate: string; shop: string;
    groceriesAmount: number; pastryAmount: number | null; travelAmount: number | null; total: number;
    hasReceipt: boolean; receipts: Receipt[]; recipients: string[];
    status: Status; sentAt: string | null; paidAt: string | null; pdfDownloadedAt: string | null; isTest: boolean;
}
export interface Row {
    sessionId: string; sessionDate: string; timeSlot: string; clientId: string; clientName: string; clientEmail: string;
    refund: Refund | null; defaultRecipients: string[];
}
export interface Settings { businessName: string; legalName: string; signatureName: string; address: string; phone: string; contactEmail: string; iban: string; bic: string; terms: string }
export type ReheatKind = 'viande' | 'poisson' | 'vegetarien' | 'vegan' | 'autre';
export interface Guide { intro: string; rules: Record<ReheatKind, string>; outro: string }
export interface GuideDish { name: string; kind: ReheatKind; fridgeDays: number | null; freezable: boolean | null; text: string; fromNote: boolean }
export interface Data {
    today: string; testMode: boolean; mailLive: boolean; sendConfigured: boolean; sendFrom: string | null;
    settings: Settings; guide: Guide | null; missing: string[]; rows: Row[]; others: Refund[];
}

export const KIND_LABEL: Record<ReheatKind, string> = { viande: 'Viande', poisson: 'Poisson', vegetarien: 'Végétarien', vegan: 'Végan', autre: 'Autres plats' };

export const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
export const dayLabel = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};
export const parseAmount = (v: string): number | null => {
    const t = v.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, '');
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
};
export const toField = (n: number | null | undefined) => (n == null ? '' : n.toFixed(2).replace('.', ','));
export const shortWhen = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** « Bientôt » next to what isn't switched on yet */
export const Soon = () => <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-700 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide">Bientôt</span>;

export const inputCls = 'w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]';

/**
 * Several e-mail addresses, as chips: type one and press Entrée (or a comma, or leave the field).
 * For the husband and the wife, an accountant…
 */
export function RecipientsInput({ value, onChange, placeholder = 'Ajouter une adresse e-mail' }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
    const [draft, setDraft] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const add = (raw: string) => {
        const parts = raw.split(/[,;\s]+/).map(p => p.trim().toLowerCase()).filter(Boolean);
        if (!parts.length) return;
        const bad = parts.find(p => !EMAIL.test(p));
        if (bad) { setProblem(`« ${bad} » n’est pas une adresse e-mail`); return; }
        onChange([...new Set([...value, ...parts])].slice(0, 6));
        setDraft('');
        setProblem(null);
    };
    return (
        <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 p-1.5 focus-within:border-[#E1567A] bg-white">
                {value.map(e => (
                    <span key={e} className="inline-flex items-center gap-1 rounded-full bg-stone-100 pl-2.5 pr-1 h-8 text-sm text-stone-800 max-w-full">
                        <span className="truncate">{e}</span>
                        <button type="button" aria-label={`Retirer ${e}`} onClick={() => onChange(value.filter(x => x !== e))} className="w-6 h-6 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-800 hover:bg-stone-200"><X className="w-3.5 h-3.5" /></button>
                    </span>
                ))}
                <input type="email" inputMode="email" value={draft} onChange={e => { setDraft(e.target.value); setProblem(null); }}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(draft); } if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1)); }}
                    onBlur={() => draft && add(draft)}
                    placeholder={value.length ? '+ une autre adresse' : placeholder}
                    className="flex-1 min-w-[10rem] h-8 px-1.5 text-[15px] focus:outline-none bg-transparent" />
            </div>
            {problem && <p className="text-xs text-amber-800">{problem}</p>}
        </div>
    );
}
