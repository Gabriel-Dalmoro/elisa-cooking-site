'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, Loader2, Settings2 } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';
import TicketDialog from '@/components/admin/refunds/TicketDialog';
import { SettingsDialog } from '@/components/admin/refunds/SettingsDialog';
import SessionDocs from '@/components/admin/apres/SessionDocs';
import GuideEditor from '@/components/admin/apres/GuideEditor';
import { dayLabel, euros, type Data, type Refund, type Row } from '@/components/admin/refunds/shared';

const PAGE = 6;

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

/** A refund whose session is no longer in the calendar, shown like a session. */
const rowOfRefund = (refund: Refund): Row => ({
    sessionId: refund.sessionId || '', sessionDate: refund.sessionDate, timeSlot: '', clientId: '',
    clientName: refund.clientName, clientEmail: refund.clientEmail, assignedTo: null, refund
});

/** Where a session stands, in two words. */
function StatusPill({ row, groceries }: { row: Row; groceries: boolean }) {
    const base = 'shrink-0 text-xs font-semibold rounded-full px-2.5 py-1 whitespace-nowrap';
    if (!groceries) return <span className={`${base} bg-stone-100 text-stone-600`}>Guide prêt</span>;
    if (!row.refund) return <span className={`${base} bg-rose-50 text-[#E1567A]`}>Ticket à ajouter</span>;
    if (row.refund.status === 'paid') return <span className={`${base} bg-emerald-50 text-emerald-700 flex items-center gap-1`}><Check className="w-3 h-3" /> Remboursé</span>;
    return <span className={`${base} bg-amber-50 text-amber-800`}>À rembourser · {euros(row.refund.total)}</span>;
}

/**
 * « Après la séance »: for every finished session, the documents the client gets — the reheating
 * guide of their dishes and, when the business does the groceries, the grocery refund with the
 * receipts. Made here in one tap, then the chef sends them her own way (WhatsApp, e-mail…).
 * The « Guide de la semaine » tab is where the owner checks the guide's dish cards.
 */
export default function Page() {
    return <Suspense fallback={null}><AfterSession /></Suspense>;
}

function AfterSession() {
    const params = useSearchParams();
    const router = useRouter();
    const tab = params.get('onglet') === 'guide' ? 'guide' : 'seances';
    const week = params.get('week');
    const wanted = params.get('session');

    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<Row | null>(null);
    const [editing, setEditing] = useState<Row | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [todoPage, setTodoPage] = useState(0);
    const [donePage, setDonePage] = useState(0);
    const { showToast, toastElement } = useToast();
    const { confirm, confirmDialog } = useConfirm();

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/apres-seance', { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
            return d as Data;
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
            return null;
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const go = useCallback((q: Record<string, string>) => {
        const s = new URLSearchParams(q).toString();
        router.replace(`/admin/apres-seance${s ? `?${s}` : ''}`, { scroll: false });
    }, [router]);

    // From the planning or the to-do list: ?session=… opens that session
    useEffect(() => {
        if (!data || !wanted) return;
        const row = data.rows.find(r => r.sessionId === wanted);
        if (row) setOpen(row); else showToast('Séance trop ancienne ou introuvable ici', 'error');
        go({});
    }, [data, wanted, go, showToast]);

    /** After a change, the open dialog shows the fresh row. */
    const refresh = async (sessionId: string, refundId?: string) => {
        const d = await load();
        if (!d) return;
        const row = d.rows.find(r => r.sessionId === sessionId && sessionId)
            || d.others.filter(r => r.id === refundId).map(rowOfRefund)[0];
        setOpen(row || null);
    };

    const setPaid = async (row: Row, paid: boolean) => {
        if (!row.refund) return;
        const res = await fetch(`/api/admin/refunds/${row.refund.id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: paid ? 'paid' : 'draft' })
        });
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        showToast(paid ? `${row.clientName} : courses remboursées` : 'Remis en attente de paiement', 'check');
        await refresh(row.sessionId, row.refund.id);
    };

    const remove = async (refund: Refund) => {
        if (!(await confirm({ title: `Supprimer le remboursement de ${refund.clientName} ?`, description: 'Le montant et la photo du ticket sont effacés.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'DELETE' });
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        setEditing(null);
        await load();
    };

    const groceries = Boolean(data?.groceries);
    // The dish cards of the guide are the owner's to check
    const canEditGuide = Boolean(data?.owner);

    const header = (
        <AdminPageHeader title="Après la séance"
            meta="Les documents à donner à vos clients après chaque séance."
            actionElement={groceries && tab === 'seances' ? (
                <button type="button" onClick={() => setSettingsOpen(true)} className="h-9 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 bg-white border border-stone-200 text-stone-700 hover:border-stone-300">
                    <Settings2 className="w-3.5 h-3.5" /> Réglages
                </button>
            ) : undefined} />
    );

    const tabs = canEditGuide && (
        <div className="flex gap-1 rounded-full bg-stone-100 p-1 w-full sm:w-auto sm:inline-flex">
            {([['seances', 'Séances'], ['guide', 'Guide de la semaine']] as const).map(([key, label]) => (
                <button key={key} type="button" onClick={() => go(key === 'guide' ? { onglet: 'guide', ...(week ? { week } : {}) } : {})}
                    className={`flex-1 sm:flex-none h-10 px-4 rounded-full text-sm font-semibold transition-colors ${tab === key ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'}`}>
                    {label}
                </button>
            ))}
        </div>
    );

    if (!data) {
        return (
            <div className="min-h-screen bg-[#FAFAF9]">
                {header}
                <div className="max-w-3xl mx-auto px-4">
                    {error ? <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-sm">{error}</div>
                        : <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                </div>
            </div>
        );
    }

    const rows = [...data.rows, ...data.others.map(rowOfRefund)];
    const isDone = (r: Row) => !groceries || r.refund?.status === 'paid';
    const todo = rows.filter(r => !isDone(r));
    const done = rows.filter(isDone);
    const owed = rows.reduce((s, r) => s + (r.refund && r.refund.status !== 'paid' ? r.refund.total : 0), 0);

    const line = (r: Row) => (
        <button key={r.refund?.id || r.sessionId} type="button" onClick={() => setOpen(r)}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-stone-50 transition-colors">
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[15px] font-semibold text-stone-900">
                    <span className="truncate">{r.clientName}</span>
                    {r.refund?.isTest && <span className="shrink-0 text-[11px] font-bold rounded-full bg-violet-100 text-violet-700 px-1.5">TEST</span>}
                </span>
                <span className="block t-meta">{dayLabel(r.sessionDate)}{r.timeSlot ? ` · ${r.timeSlot}` : ''}</span>
            </span>
            <StatusPill row={r} groceries={groceries} />
            <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
        </button>
    );

    const list = (items: Row[], page: number, setPage: (p: number) => void) => (
        <>
            <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                {items.slice(page * PAGE, (page + 1) * PAGE).map(line)}
            </div>
            <Pager page={Math.min(page, Math.max(0, Math.ceil(items.length / PAGE) - 1))} count={items.length} onPage={setPage} />
        </>
    );

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-10">
            {header}
            <div className="max-w-3xl mx-auto px-4 space-y-6">
                {tabs}

                {tab === 'guide' && canEditGuide ? (
                    <GuideEditor week={week} onWeek={w => go({ onglet: 'guide', week: w })} />
                ) : (
                    <>
                        {data.testMode && groceries && (
                            <div className="bg-violet-50 border border-violet-200 text-violet-900 rounded-2xl p-3 text-sm">
                                Aperçu de test : les remboursements créés ici sont marqués TEST.
                            </div>
                        )}
                        {groceries && data.missing.length > 0 && (
                            <button type="button" onClick={() => setSettingsOpen(true)} className="w-full text-left bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">
                                Pour le PDF de remboursement, ajoutez {data.missing.join(' et ')} dans <strong>Réglages</strong>.
                            </button>
                        )}

                        {rows.length === 0 ? (
                            <p className="text-sm text-stone-500 px-1 py-6 text-center">Pas encore de séance ces dernières semaines.</p>
                        ) : groceries ? (
                            <>
                                <section className="space-y-2">
                                    <h2 className="t-label px-1">À faire{todo.length > 0 && <span className="text-stone-400"> · {todo.length}</span>}{owed > 0 && <span className="text-stone-400"> · {euros(owed)} à recevoir</span>}</h2>
                                    {todo.length === 0 ? <p className="text-sm text-stone-500 px-1">Tout est à jour.</p> : list(todo, todoPage, setTodoPage)}
                                </section>
                                {done.length > 0 && (
                                    <section className="space-y-2">
                                        <h2 className="t-label px-1">Terminées</h2>
                                        {list(done, donePage, setDonePage)}
                                    </section>
                                )}
                            </>
                        ) : (
                            <section className="space-y-2">
                                <h2 className="t-label px-1">Dernières séances</h2>
                                {list(done, donePage, setDonePage)}
                            </section>
                        )}
                    </>
                )}
            </div>

            {open && (
                <SessionDocs row={open} groceries={groceries} onClose={() => setOpen(null)}
                    onAddTicket={() => { setEditing(open); setOpen(null); }}
                    onPaid={paid => setPaid(open, paid)}
                    onCheckGuide={w => { setOpen(null); go({ onglet: 'guide', week: w }); }} />
            )}
            {editing && (
                <TicketDialog row={editing} onClose={() => { const r = editing; setEditing(null); setOpen(r); }} onDelete={remove}
                    onSaved={async id => {
                        const r = editing;
                        setEditing(null);
                        showToast('Remboursement enregistré', 'check');
                        await refresh(r.sessionId, id);
                    }} />
            )}
            {settingsOpen && data.settings && (
                <SettingsDialog settings={data.settings} onClose={() => setSettingsOpen(false)}
                    onSaved={() => { setSettingsOpen(false); showToast('Coordonnées enregistrées', 'check'); load(); }} />
            )}
            {toastElement}
            {confirmDialog}
        </div>
    );
}
