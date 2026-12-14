'use client';

/** What « Après la séance » and its dialogs share: types, formatting. */

export type Status = 'draft' | 'sent' | 'paid';
export interface Receipt { id: string; shop: string; amount: number; hasPhoto: boolean }
export interface Refund {
    id: string; sessionId: string | null; clientName: string; clientEmail: string; sessionDate: string; shop: string;
    groceriesAmount: number; pastryAmount: number | null; travelAmount: number | null; total: number;
    hasReceipt: boolean; receipts: Receipt[]; recipients: string[];
    status: Status; sentAt: string | null; paidAt: string | null; pdfDownloadedAt: string | null; isTest: boolean;
}
export interface Settings { businessName: string; legalName: string; signatureName: string; address: string; phone: string; contactEmail: string; iban: string; bic: string; terms: string }
export interface Row {
    sessionId: string; sessionDate: string; timeSlot: string; clientId: string; clientName: string; clientEmail: string;
    assignedTo: string | null; refund: Refund | null;
}
/** « Après la séance »: groceries = this business does its clients' groceries (refunds shown). */
export interface Data {
    today: string; testMode: boolean; owner: boolean; groceries: boolean;
    settings: Settings | null; missing: string[]; rows: Row[]; others: Refund[];
}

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

export const inputCls = 'w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]';
