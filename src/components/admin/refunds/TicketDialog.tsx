'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, FileText, ImageUp, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { prepareReceipt, readReceipt, type ReceiptGuess } from '@/lib/refunds/readReceipt';
import { dayLabel, euros, parseAmount, toField, type Refund, type Row } from './shared';

/** One receipt being filled in: an existing one (id) or a new one, with its photo. */
interface Draft {
    key: string;
    id?: string;
    shop: string;
    amount: string;
    photo: string | null;      // new photo (JPEG data URL)
    savedPhoto: string | null; // the photo already saved (URL)
    reading: boolean;
    guess: ReceiptGuess | null;
}

let seq = 0;
const blank = (): Draft => ({ key: `new-${++seq}`, shop: '', amount: '', photo: null, savedPhoto: null, reading: false, guess: null });

/**
 * The receipts of one session. Several receipts are fine (two shops,
 * the market and the supermarket…): each its photo, shop and amount; the refund is their total.
 */
export default function TicketDialog({ row, travelFee, canRemember, onClose, onSaved, onDelete }: {
    row: Row;
    travelFee: number | null;  // the client's usual travel fee: filled in by itself on a new refund
    canRemember: boolean;      // the owner can keep a new amount for next time
    onClose: () => void;
    onSaved: (id: string, warning?: string) => void;
    onDelete: (refund: Refund) => void;
}) {
    const r = row.refund;
    const [receipts, setReceipts] = useState<Draft[]>(() => r?.receipts.length
        ? r.receipts.map(x => ({
            key: x.id, id: x.id, shop: x.shop, amount: toField(x.amount), photo: null, reading: false, guess: null,
            savedPhoto: x.hasPhoto && !x.id.startsWith('legacy-') ? `/api/admin/refunds/${r.id}/receipts/${x.id}` : null
        }))
        : [blank()]);
    const [pastry, setPastry] = useState(toField(r?.pastryAmount));
    const [travel, setTravel] = useState(toField(r ? r.travelAmount : travelFee));
    // First amount for this client: kept unless unticked. A different one: just this time unless ticked.
    const [remember, setRemember] = useState(travelFee === null);
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const [phone, setPhone] = useState(false);
    const [dragKey, setDragKey] = useState<string | null>(null);
    const cameraRef = useRef<HTMLInputElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const target = useRef<string | null>(null); // which receipt the picked file is for
    useEffect(() => { setPhone(window.matchMedia('(pointer: coarse)').matches); }, []);

    const patch = (key: string, p: Partial<Draft>) => setReceipts(list => list.map(d => (d.key === key ? { ...d, ...p } : d)));
    const amounts = receipts.map(d => parseAmount(d.amount));
    const groceries = amounts.reduce<number>((s, a) => s + (a || 0), 0);
    const total = groceries + (parseAmount(pastry) || 0) + (parseAmount(travel) || 0);
    const newFee = canRemember && travel !== '' && (parseAmount(travel) || 0) > 0 && parseAmount(travel) !== travelFee;
    const busy = receipts.some(d => d.reading);
    const complete = receipts.length > 0 && amounts.every(a => a !== null);

    const onFile = async (key: string, file: File | undefined) => {
        if (!file) return;
        setProblem(null);
        patch(key, { reading: true });
        try {
            const small = await prepareReceipt(file);
            patch(key, { photo: small });
            const g = await readReceipt(small).catch(() => null);
            setReceipts(list => list.map(d => d.key !== key ? d : {
                ...d, reading: false, guess: g,
                amount: d.amount || (g?.total != null ? toField(g.total) : ''),
                shop: d.shop || g?.shop || ''
            }));
        } catch (e) {
            patch(key, { reading: false });
            setProblem(e instanceof Error ? e.message : 'Photo illisible');
        }
    };
    const pick = (key: string, camera: boolean) => { target.current = key; (camera ? cameraRef : fileRef).current?.click(); };

    // Computer: paste a screenshot (Ctrl / Cmd + V): it goes to the first receipt without a photo, or a new one
    useEffect(() => {
        const paste = (e: ClipboardEvent) => {
            const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/') || f.type === 'application/pdf');
            if (!file) return;
            e.preventDefault();
            const free = receipts.find(d => !d.photo && !d.savedPhoto);
            if (free) onFile(free.key, file);
            else { const d = blank(); setReceipts(list => [...list, d]); setTimeout(() => onFile(d.key, file), 0); }
        };
        window.addEventListener('paste', paste);
        return () => window.removeEventListener('paste', paste);
    });

    const save = async () => {
        if (!complete) { setProblem('Indiquez le montant de chaque ticket.'); return; }
        setSaving(true);
        setProblem(null);
        try {
            const res = await fetch('/api/admin/refunds', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sessionId: row.sessionId,
                    receipts: receipts.map((d, i) => ({ id: d.id, shop: d.shop, amount: amounts[i], photo: d.photo })),
                    pastryAmount: parseAmount(pastry), travelAmount: parseAmount(travel), rememberTravel: newFee && remember
                })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Enregistrement impossible');
            onSaved(d.id, d.warning);
        } catch (e) {
            setProblem(e instanceof Error ? e.message : 'Enregistrement impossible');
            setSaving(false);
        }
    };

    const extra = (label: string, value: string, set: (v: string) => void, usual: number | null = null) => (
        <div className="flex items-center gap-3">
            <label className="flex-1 flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={value !== ''} onChange={e => set(e.target.checked ? toField(usual ?? 0) : '')} className="w-4 h-4 accent-[#E1567A]" />
                {label}
            </label>
            {value !== '' && (
                <span className="relative w-28">
                    <input inputMode="decimal" value={value} onChange={e => set(e.target.value)} onFocus={e => e.target.select()}
                        className="w-full h-10 rounded-xl border border-stone-200 pl-3 pr-7 text-right text-sm tabular-nums focus:outline-none focus:border-[#E1567A]" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">€</span>
                </span>
            )}
        </div>
    );

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">Courses de {row.clientName}</DialogTitle>
                    <p className="t-meta text-left">Séance du {dayLabel(row.sessionDate)}{row.timeSlot ? ` · ${row.timeSlot}` : ''}</p>
                </DialogHeader>

                <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { if (target.current) onFile(target.current, e.target.files?.[0]); e.target.value = ''; }} />
                <input ref={fileRef} type="file" accept="image/*,application/pdf,.heic,.heif" className="hidden" onChange={e => { if (target.current) onFile(target.current, e.target.files?.[0]); e.target.value = ''; }} />

                <div className="space-y-5">
                    {/* The receipts */}
                    <section className="space-y-2.5">
                        <p className="t-label">{receipts.length > 1 ? `${receipts.length} tickets` : 'Ticket de caisse'}</p>
                        {receipts.map((d, i) => {
                            const img = d.photo || d.savedPhoto;
                            return (
                                <div key={d.key} className="rounded-2xl border border-stone-200 p-3 space-y-2.5"
                                    onDragOver={e => { e.preventDefault(); setDragKey(d.key); }} onDragLeave={() => setDragKey(null)}
                                    onDrop={e => { e.preventDefault(); setDragKey(null); onFile(d.key, e.dataTransfer.files?.[0]); }}>
                                    <div className={`flex gap-3 ${phone && !img ? 'flex-col' : ''}`}>
                                        {img ? (
                                            <button type="button" onClick={() => pick(d.key, phone)} title="Changer la photo" className="relative shrink-0">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={img} alt={`Ticket ${i + 1}`} className="w-16 h-20 object-cover rounded-xl border border-stone-200" />
                                                {d.reading && <span className="absolute inset-0 rounded-xl bg-white/70 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-stone-500" /></span>}
                                            </button>
                                        ) : phone ? (
                                            <span className="grid grid-cols-2 gap-2">
                                                <button type="button" onClick={() => pick(d.key, true)} className="h-12 rounded-xl border-2 border-dashed border-rose-200 bg-rose-50/50 text-[#c94567] text-sm font-semibold flex items-center justify-center gap-2">
                                                    {d.reading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />} Prendre en photo
                                                </button>
                                                <button type="button" onClick={() => pick(d.key, false)} className="h-12 rounded-xl border-2 border-dashed border-stone-200 text-stone-600 text-sm font-semibold flex items-center justify-center gap-2">
                                                    <ImageUp className="w-5 h-5" /> Photo ou PDF
                                                </button>
                                            </span>
                                        ) : (
                                            <button type="button" onClick={() => pick(d.key, false)}
                                                className={`w-28 h-20 shrink-0 rounded-xl border-2 border-dashed text-[11px] font-semibold flex flex-col items-center justify-center gap-1 text-center px-1 ${dragKey === d.key ? 'border-[#E1567A] bg-rose-50 text-[#c94567]' : 'border-stone-200 text-stone-500 hover:bg-stone-50'}`}>
                                                {d.reading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImageUp className="w-5 h-5" />}
                                                Glissez ou cliquez
                                            </button>
                                        )}
                                        <div className="flex-1 min-w-0 grid grid-cols-[1fr_7rem] gap-2 content-start">
                                            <input value={d.shop} onChange={e => patch(d.key, { shop: e.target.value })} placeholder="Magasin" aria-label={`Magasin du ticket ${i + 1}`}
                                                className="h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A] min-w-0" />
                                            <span className="relative">
                                                <input inputMode="decimal" value={d.amount} onChange={e => patch(d.key, { amount: e.target.value })} placeholder="0,00" aria-label={`Montant du ticket ${i + 1}`}
                                                    className="w-full h-11 rounded-xl border border-stone-300 pl-3 pr-7 text-right text-[15px] font-semibold tabular-nums focus:outline-none focus:border-[#E1567A]" />
                                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">€</span>
                                            </span>
                                            <span className="col-span-2 flex items-center justify-between gap-2 min-h-5">
                                                {d.reading ? <span className="t-meta flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Lecture du ticket…</span>
                                                    : d.guess?.total != null ? <span className={`text-xs flex items-center gap-1 ${d.guess.sure ? 'text-emerald-700' : 'text-amber-700'}`}><Sparkles className="w-3 h-3" /> Lu : {euros(d.guess.total)}{d.guess.sure ? '' : ', à vérifier'}</span>
                                                        : d.photo && !d.guess ? <span className="t-meta">Montant non lu : tapez-le.</span> : <span />}
                                                {receipts.length > 1 && (
                                                    <button type="button" onClick={() => setReceipts(list => list.filter(x => x.key !== d.key))} className="text-xs text-stone-400 hover:text-red-600 flex items-center gap-1"><X className="w-3 h-3" /> Retirer</button>
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        <button type="button" onClick={() => setReceipts(list => [...list, blank()])}
                            className="w-full h-10 rounded-xl border border-dashed border-stone-300 text-sm font-semibold text-stone-600 hover:border-[#E1567A] hover:text-[#c94567] flex items-center justify-center gap-1.5">
                            <Plus className="w-4 h-4" /> Ajouter un autre ticket
                        </button>
                        {!phone && <p className="t-meta">Photo ou PDF · glissez le fichier sur un ticket, ou Ctrl+V pour coller une capture.</p>}
                    </section>

                    {/* Extras and total */}
                    <section className="space-y-3">
                        {extra('Option pâtisserie', pastry, setPastry)}
                        {extra('Frais de déplacement', travel, setTravel, travelFee)}
                        {newFee && (
                            <label className="flex items-center gap-2 pl-6 text-sm text-stone-600">
                                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} className="w-4 h-4 accent-[#E1567A]" />
                                Toujours mettre ce montant pour {row.clientName}
                            </label>
                        )}
                        <div className="flex items-center justify-between border-t border-stone-100 pt-3">
                            <span className="text-sm font-semibold text-stone-700">Total à rembourser{receipts.length > 1 ? <span className="t-meta"> · {receipts.length} tickets</span> : ''}</span>
                            <span className="text-lg font-bold text-stone-900 tabular-nums">{euros(total)}</span>
                        </div>
                    </section>

                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}

                    <div className="space-y-2">
                        <button type="button" disabled={saving || busy || !complete} onClick={save}
                            className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Enregistrer et faire le PDF
                        </button>
                        {r && (
                            <div className="flex justify-end">
                                <button type="button" onClick={() => onDelete(r)} className="text-sm text-stone-400 hover:text-red-600 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Supprimer</button>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
