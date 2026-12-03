'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Camera, Check, ChevronLeft, ChevronRight, Download, Mail, Loader2, Settings2, Wallet } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';
import TicketDialog from '@/components/admin/refunds/TicketDialog';
import { ReadyDialog, SendDialog, SettingsDialog } from '@/components/admin/refunds/BundleDialogs';
import { dayLabel, euros, shortWhen, Soon, type Data, type Refund, type Row, type Status } from '@/components/admin/refunds/shared';

const daysSince = (iso: string | null) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : 0);
const PAGE = 6;

/** Page through a long list, a few at a time */
function Pager({ page, count, onPage }: { page: number; count: number; onPage: (p: number) => void }) {
    const pages = Math.ceil(count / PAGE);
    if (pages <= 1) return null;
    return (
        <div className="flex items-center justify-between px-1 pt-1">
            <span className="t-meta">{page * PAGE + 1}–{Math.min(count, (page + 1) * PAGE)} sur {count}</span>
            <span className="flex items-center gap-1">
                <button type="button" aria-label="Précédents" disabled={page === 0} onClick={() => onPage(page - 1)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:text-stone-300 disabled:hover:bg-transparent"><ChevronLeft className="w-4 h-4" /></button>
                <span className="text-xs font-semibold text-stone-500 tabular-nums w-10 text-center">{page + 1} / {pages}</span>
                <button type="button" aria-label="Suivants" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-stone-600 hover:bg-stone-100 disabled:text-stone-300 disabled:hover:bg-transparent"><ChevronRight className="w-4 h-4" /></button>
            </span>
        </div>
    );
}

/**
 * Remboursements des courses (Elisa only). After each session: the receipt(s) in photo, the
 * amounts (read from the photos, checked by her), then the documents for the client — her
 * « Demande de remboursement » with the receipts, and the reheating guide of the session's dishes —
 * sent to one or more addresses. Then « Payé » when the transfer arrives.
 */
export default function Page() {
    return <Suspense fallback={null}><RefundsPage /></Suspense>;
}

function RefundsPage() {
    const params = useSearchParams();
    const router = useRouter();
    const [data, setData] = useState<Data | null>(null);
    const [ready, setReady] = useState<Refund | null>(null);
    const [todoPage, setTodoPage] = useState(0);
    const [paidPage, setPaidPage] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<Row | null>(null);
    const [sending, setSending] = useState<Refund | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [showPaid, setShowPaid] = useState(false);
    const { showToast, toastElement } = useToast();
    const { confirm, confirmDialog } = useConfirm();

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/refunds', { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    // From the planning: /admin/remboursements?session=… opens that session's ticket (or its PDF)
    const wanted = params.get('session');
    useEffect(() => {
        if (!data || !wanted) return;
        const row = data.rows.find(r => r.sessionId === wanted);
        if (row) {
            if (row.refund) setReady(row.refund); else setEditing(row);
        } else showToast('Séance trop ancienne ou introuvable ici', 'error');
        router.replace('/admin/remboursements');
    }, [data, wanted, router, showToast]);

    const setStatus = async (refund: Refund, status: Status, message: string) => {
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        showToast(message, 'check');
        load();
    };

    const remove = async (refund: Refund) => {
        if (!(await confirm({ title: `Supprimer le remboursement de ${refund.clientName} ?`, description: 'Le montant et la photo du ticket sont effacés.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'DELETE' });
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        setEditing(null);
        load();
    };

    if (!data) {
        return (
            <div className="min-h-screen bg-[#FAFAF9]">
                <AdminPageHeader title="Remboursements courses" />
                <div className="max-w-3xl mx-auto px-4">
                    {error ? <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-sm">{error}</div>
                        : <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                </div>
            </div>
        );
    }

    const all = [...data.rows.map(r => r.refund).filter((r): r is Refund => Boolean(r)), ...data.others];
    const todo = data.rows.filter(r => !r.refund);
    const drafts = all.filter(r => r.status === 'draft');
    const waiting = all.filter(r => r.status === 'sent');
    const paid = all.filter(r => r.status === 'paid');
    const owed = waiting.reduce((s, r) => s + r.total, 0);
    const rowOf = (refund: Refund): Row => data.rows.find(r => r.refund?.id === refund.id) || {
        sessionId: refund.sessionId || '', sessionDate: refund.sessionDate, timeSlot: '', clientId: '', clientName: refund.clientName, clientEmail: refund.clientEmail, refund,
        defaultRecipients: refund.recipients
    };

    const refundLine = (r: Refund, actions: React.ReactNode, meta?: string) => (
        <div key={r.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5">
            <button type="button" onClick={() => setReady(r)} className="flex-1 min-w-0 text-left flex items-center gap-3 group">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"><Wallet className="w-[18px] h-[18px]" /></span>
                <span className="min-w-0">
                    <span className="flex items-center gap-2 text-[15px] font-semibold text-stone-900">
                        <span className="truncate">{r.clientName}</span>
                        {r.isTest && <span className="shrink-0 text-[11px] font-bold rounded-full bg-violet-100 text-violet-700 px-1.5">TEST</span>}
                    </span>
                    <span className="block t-meta">{dayLabel(r.sessionDate)}{r.receipts.length > 1 ? ` · ${r.receipts.length} tickets` : r.shop ? ` · ${r.shop}` : ''}{meta ? ` · ${meta}` : ''}</span>
                </span>
                <span className="ml-auto font-semibold text-stone-900 tabular-nums whitespace-nowrap">{euros(r.total)}</span>
            </button>
            <div className="flex items-center gap-2 sm:justify-end">{actions}</div>
        </div>
    );

    const pill = 'h-9 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors';

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-10">
            <AdminPageHeader title="Remboursements courses" meta={waiting.length ? `${euros(owed)} en attente de paiement` : undefined}
                actionElement={
                    <button type="button" onClick={() => setSettingsOpen(true)} className={`${pill} bg-white border border-stone-200 text-stone-700 hover:border-stone-300`}>
                        <Settings2 className="w-3.5 h-3.5" /> Réglages
                    </button>
                } />

            <div className="max-w-3xl mx-auto px-4 space-y-8">
                {data.testMode && (
                    <div className="bg-violet-50 border border-violet-200 text-violet-900 rounded-2xl p-3 text-sm">
                        Aperçu de test : vous pouvez tout essayer, aucun e-mail ne part. Les remboursements créés ici sont marqués TEST.
                    </div>
                )}
                {data.missing.length > 0 && (
                    <button type="button" onClick={() => setSettingsOpen(true)} className="w-full text-left bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">
                        Pour envoyer les demandes, ajoutez {data.missing.join(' et ')} dans <strong>Vos coordonnées</strong>.
                    </button>
                )}

                {/* 1 · Sessions with no refund yet */}
                <section className="space-y-2">
                    <h2 className="t-label px-1">Tickets à ajouter{todo.length > 0 && <span className="text-stone-400"> · {todo.length}</span>}</h2>
                    {todo.length === 0 ? (
                        <p className="text-sm text-stone-500 px-1">Tout est à jour.</p>
                    ) : (
                        <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                            {todo.slice(todoPage * PAGE, (todoPage + 1) * PAGE).map(r => (
                                <button key={r.sessionId} type="button" onClick={() => setEditing(r)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-stone-50 transition-colors">
                                    <span className="w-10 h-10 rounded-xl bg-rose-50 text-[#E1567A] flex items-center justify-center shrink-0"><Camera className="w-[18px] h-[18px]" /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-semibold text-stone-900 truncate">{r.clientName}</span>
                                        <span className="block t-meta">{dayLabel(r.sessionDate)} · {r.timeSlot}</span>
                                    </span>
                                    <span className="text-xs font-semibold text-[#E1567A] flex items-center gap-1 shrink-0">Ajouter le ticket <ChevronRight className="w-4 h-4" /></span>
                                </button>
                            ))}
                        </div>
                    )}
                    <Pager page={Math.min(todoPage, Math.max(0, Math.ceil(todo.length / PAGE) - 1))} count={todo.length} onPage={setTodoPage} />
                </section>

                {/* 2 · Ready, not sent */}
                {drafts.length > 0 && (
                    <section className="space-y-2">
                        <h2 className="t-label px-1">À envoyer</h2>
                        <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                            {drafts.map(r => refundLine(r, (
                                <>
                                    <button type="button" onClick={() => setReady(r)} className={`${pill} bg-[#E1567A] text-white hover:bg-[#c94567]`}><Download className="w-3.5 h-3.5" /> Documents</button>
                                    <button type="button" onClick={() => setStatus(r, 'sent', `${r.clientName} : marqué comme envoyé`)} className={`${pill} bg-white border border-stone-200 text-stone-700 hover:border-stone-300`}><Check className="w-3.5 h-3.5" /> Envoyé</button>
                                    {!data.mailLive && <span title="Bientôt : l’e-mail partira directement de l’app" className={`${pill} bg-stone-100 text-stone-400 cursor-not-allowed hidden sm:flex`}><Mail className="w-3.5 h-3.5" /> E-mail <Soon /></span>}
                                </>
                            ), r.pdfDownloadedAt ? `PDF téléchargé ${shortWhen(r.pdfDownloadedAt)}` : 'PDF pas encore téléchargé'))}
                        </div>
                        <p className="t-meta px-1">« Documents » : le remboursement (avec les tickets) et le guide de réchauffage, à envoyer au client. Puis touchez « Envoyé ».</p>
                    </section>
                )}

                {/* 3 · Sent, waiting for the transfer */}
                {waiting.length > 0 && (
                    <section className="space-y-2">
                        <h2 className="t-label px-1">En attente de paiement</h2>
                        <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                            {waiting.map(r => {
                                const days = daysSince(r.sentAt);
                                return refundLine(r, (
                                    <>
                                        <a href={`/api/admin/refunds/${r.id}/pdf?download=1`} className={`${pill} bg-white border border-stone-200 text-stone-700 hover:border-stone-300`}><Download className="w-3.5 h-3.5" /> PDF</a>
                                        <button type="button" onClick={() => setStatus(r, 'paid', `${r.clientName} : remboursement reçu`)} className={`${pill} bg-emerald-600 text-white hover:bg-emerald-700`}><Check className="w-3.5 h-3.5" /> Payé</button>
                                    </>
                                ), days >= 3 ? `envoyé il y a ${days} jours` : days >= 1 ? `envoyé il y a ${days} j` : 'envoyé aujourd’hui');
                            })}
                        </div>
                    </section>
                )}

                {/* 4 · Paid */}
                {paid.length > 0 && (
                    <section className="space-y-2">
                        <button type="button" onClick={() => setShowPaid(v => !v)} className="t-label px-1 flex items-center gap-1">
                            Payés ({paid.length}) <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showPaid ? 'rotate-90' : ''}`} />
                        </button>
                        {showPaid && (
                            <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                                {paid.slice(paidPage * PAGE, (paidPage + 1) * PAGE).map(r => refundLine(r, (
                                    <button type="button" onClick={() => setStatus(r, 'sent', 'Remis en attente de paiement')} className="text-xs font-semibold text-stone-400 hover:text-stone-700 underline">Pas encore payé</button>
                                )))}
                            </div>
                        )}
                        {showPaid && <Pager page={paidPage} count={paid.length} onPage={setPaidPage} />}
                    </section>
                )}
            </div>

            {editing && (
                <TicketDialog row={editing} onClose={() => setEditing(null)} onDelete={remove}
                    onSaved={async (id, next) => {
                        setEditing(null);
                        await load();
                        if (next) {
                            const res = await fetch(`/api/admin/refunds/${id}`, { cache: 'no-store' });
                            const d = await res.json().catch(() => null);
                            if (d?.refund) setReady(d.refund);
                        } else showToast('Remboursement enregistré', 'check');
                    }} />
            )}
            {ready && (
                <ReadyDialog refund={ready} data={data} onClose={() => { setReady(null); load(); }}
                    onRecipients={recipients => setReady(r => (r ? { ...r, recipients } : r))}
                    onEdit={() => { const r = ready; setReady(null); setEditing(rowOf(r)); }}
                    onEmail={() => { const r = ready; setReady(null); setSending(r); }}
                    onSent={async () => { const r = ready; setReady(null); await setStatus(r, 'sent', `${r.clientName} : marqué comme envoyé`); }} />
            )}
            {sending && (
                <SendDialog refund={sending} data={data} onClose={() => setSending(null)}
                    onSent={test => {
                        setSending(null);
                        showToast(test ? 'Aperçu de test : rien n’est parti, marqué comme envoyé' : 'E-mail envoyé avec les 2 PDF', 'check');
                        load();
                    }} />
            )}
            {settingsOpen && <SettingsDialog settings={data.settings} guide={data.guide} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); showToast('Coordonnées enregistrées', 'check'); load(); }} />}
            {toastElement}
            {confirmDialog}
        </div>
    );
}

