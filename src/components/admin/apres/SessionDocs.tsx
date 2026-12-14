'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Camera, Check, Download, ExternalLink, FileText, Flame, Loader2, Pencil } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { dayLabel, euros, type Row } from '@/components/admin/refunds/shared';

const guidePdf = (sessionId: string, download = false) => `/api/admin/apres-seance/${encodeURIComponent(sessionId)}/guide/pdf${download ? '?download=1' : ''}`;
const refundPdf = (id: string, download = false) => `/api/admin/refunds/${id}/pdf${download ? '?download=1' : ''}`;

interface GuideInfo { weekStart: string; dishes: { name: string; source: 'card' | 'inherited' | 'template' }[] }

/** Starts a download without leaving the page (one after the other, so the browser keeps both). */
function download(urls: string[]) {
    urls.forEach((url, i) => setTimeout(() => {
        const a = document.createElement('a');
        a.href = url;
        a.rel = 'noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }, i * 700));
}

function DocCard({ icon, tone, title, detail, children }: { icon: React.ReactNode; tone: 'amber' | 'rose'; title: string; detail: React.ReactNode; children?: React.ReactNode }) {
    return (
        <div className="rounded-2xl border border-stone-200 p-4 space-y-3">
            <div className="flex items-start gap-3">
                <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone === 'amber' ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-[#E1567A]'}`}>{icon}</span>
                <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-stone-900">{title}</span>
                    <span className="block text-sm text-stone-600">{detail}</span>
                </span>
            </div>
            {children}
        </div>
    );
}

const btn = 'h-10 px-4 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors';

/**
 * One finished session: what the client gets, ready to look at and download. The chef sends the
 * files herself (WhatsApp, e-mail…). The refund only for a business that does the groceries.
 */
export default function SessionDocs({ row, groceries, onClose, onAddTicket, onPaid, onCheckGuide }: {
    row: Row;
    groceries: boolean;
    onClose: () => void;
    onAddTicket: () => void;
    onPaid: (paid: boolean) => Promise<void>;
    onCheckGuide: (weekStart: string) => void;
}) {
    const [guide, setGuide] = useState<GuideInfo | null>(null);
    const [paying, setPaying] = useState(false);
    const refund = groceries ? row.refund : null;
    const paid = refund?.status === 'paid';

    useEffect(() => {
        fetch(`/api/admin/apres-seance/${encodeURIComponent(row.sessionId)}/guide`, { cache: 'no-store' })
            .then(r => r.json()).then(d => setGuide(d.dishes ? d : { weekStart: '', dishes: [] }))
            .catch(() => setGuide({ weekStart: '', dishes: [] }));
    }, [row.sessionId]);

    const toCheck = guide?.dishes.filter(d => d.source === 'template') || [];
    const files = [guidePdf(row.sessionId, true), ...(refund ? [refundPdf(refund.id, true)] : [])];
    const waitingForTicket = groceries && !refund;

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="font-serif text-xl text-left">{row.clientName}</DialogTitle>
                    <p className="text-sm text-stone-500 text-left">Séance du {dayLabel(row.sessionDate)}{row.timeSlot ? ` · ${row.timeSlot.toLowerCase()}` : ''}</p>
                </DialogHeader>

                <div className="space-y-3">
                    {/* 1 · Reheating guide: always */}
                    <DocCard icon={<Flame className="w-5 h-5" />} tone="amber" title="Guide de réchauffage"
                        detail={!guide ? 'Préparation…' : guide.dishes.length === 0 ? 'Aucun plat trouvé pour cette séance.' : `Ses ${guide.dishes.length} plat${guide.dishes.length > 1 ? 's' : ''}, comment les garder et les réchauffer`}>
                        {toCheck.length > 0 && (
                            <button type="button" onClick={() => onCheckGuide(guide!.weekStart)} className="w-full text-left flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-900">
                                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                                <span><strong>{toCheck.length === 1 ? '1 plat à vérifier' : `${toCheck.length} plats à vérifier`}</strong> ({toCheck.map(d => d.name).join(', ')}). Touchez ici pour le faire.</span>
                            </button>
                        )}
                        {guide && guide.dishes.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                <a href={guidePdf(row.sessionId)} target="_blank" rel="noreferrer" className={`${btn} border border-stone-300 text-stone-700 hover:border-stone-400`}><ExternalLink className="w-4 h-4" /> Voir</a>
                                <a href={guidePdf(row.sessionId, true)} className={`${btn} border border-stone-300 text-stone-700 hover:border-stone-400`}><Download className="w-4 h-4" /> Télécharger</a>
                            </div>
                        )}
                    </DocCard>

                    {/* 2 · Grocery refund: only when the business does the groceries */}
                    {groceries && (
                        refund ? (
                            <DocCard icon={<FileText className="w-5 h-5" />} tone="rose" title="Remboursement des courses"
                                detail={<>{euros(refund.total)} · {refund.receipts.length > 1 ? `${refund.receipts.length} tickets joints` : 'ticket joint'}</>}>
                                <div className="flex flex-wrap gap-2">
                                    <a href={refundPdf(refund.id)} target="_blank" rel="noreferrer" className={`${btn} border border-stone-300 text-stone-700 hover:border-stone-400`}><ExternalLink className="w-4 h-4" /> Voir</a>
                                    <a href={refundPdf(refund.id, true)} className={`${btn} border border-stone-300 text-stone-700 hover:border-stone-400`}><Download className="w-4 h-4" /> Télécharger</a>
                                    <button type="button" onClick={onAddTicket} className={`${btn} text-stone-500 hover:text-stone-800`}><Pencil className="w-4 h-4" /> Modifier</button>
                                </div>
                            </DocCard>
                        ) : (
                            <DocCard icon={<Camera className="w-5 h-5" />} tone="rose" title="Remboursement des courses"
                                detail="Prenez le ticket en photo : le montant se remplit tout seul.">
                                <button type="button" onClick={onAddTicket} className={`${btn} bg-[#E1567A] hover:bg-[#c94567] text-white`}><Camera className="w-4 h-4" /> Ajouter le ticket</button>
                            </DocCard>
                        )
                    )}

                    {/* Everything at once */}
                    {guide && guide.dishes.length > 0 && !waitingForTicket && (
                        <button type="button" onClick={() => download(files)}
                            className="w-full h-12 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                            <Download className="w-4 h-4" /> {files.length > 1 ? 'Télécharger les 2 PDF' : 'Télécharger le PDF'}
                        </button>
                    )}

                    {/* The transfer arrived? */}
                    {refund && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl bg-stone-50 px-4 py-3">
                            <span className="text-sm text-stone-700">{paid ? <>Courses remboursées <Check className="inline w-4 h-4 text-emerald-600" /></> : 'Le client vous a remboursé ?'}</span>
                            <button type="button" disabled={paying} onClick={async () => { setPaying(true); await onPaid(!paid); setPaying(false); }}
                                className={paid ? 'text-xs font-semibold text-stone-400 hover:text-stone-700 underline' : `${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>
                                {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : paid ? 'Pas encore' : <><Check className="w-4 h-4" /> Oui, payé</>}
                            </button>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
