'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Camera, Check, ChevronLeft, ChevronRight, Download, FileText, ImageUp, Loader2, Mail, Settings2, Sparkles, Trash2, Wallet } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';
import { prepareReceipt, readReceipt, type ReceiptGuess } from '@/lib/refunds/readReceipt';

type Status = 'draft' | 'sent' | 'paid';
interface Refund {
    id: string; sessionId: string | null; clientName: string; clientEmail: string; sessionDate: string; shop: string;
    groceriesAmount: number; pastryAmount: number | null; travelAmount: number | null; total: number; reference: string;
    hasReceipt: boolean; status: Status; sentAt: string | null; paidAt: string | null; pdfDownloadedAt: string | null; isTest: boolean;
}
interface Row { sessionId: string; sessionDate: string; timeSlot: string; clientId: string; clientName: string; clientEmail: string; refund: Refund | null }
interface Settings { businessName: string; legalName: string; signatureName: string; address: string; phone: string; contactEmail: string; iban: string; bic: string; terms: string }
interface Data { today: string; testMode: boolean; mailLive: boolean; sendConfigured: boolean; sendFrom: string | null; settings: Settings; missing: string[]; rows: Row[]; others: Refund[] }

const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
const dayLabel = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};
const parseAmount = (v: string): number | null => {
    const t = v.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, '');
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
};
const toField = (n: number | null | undefined) => (n == null ? '' : n.toFixed(2).replace('.', ','));
const daysSince = (iso: string | null) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : 0);
const shortWhen = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));
const PAGE = 6;

/** « Bientôt » next to what isn't switched on yet */
const Soon = () => <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-700 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide">Bientôt</span>;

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
 * Remboursements des courses (Elisa only). After each session: a photo of the receipt, the amount
 * (read from the photo, checked by her), and the app makes her « Demande de remboursement » with the
 * receipt attached and the e-mail, sent from her Gmail. Then « Payé » when the transfer arrives.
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
        sessionId: refund.sessionId || '', sessionDate: refund.sessionDate, timeSlot: '', clientId: '', clientName: refund.clientName, clientEmail: refund.clientEmail, refund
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
                    <span className="block t-meta">{dayLabel(r.sessionDate)}{r.shop ? ` · ${r.shop}` : ''}{meta ? ` · ${meta}` : ''}</span>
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
                        <Settings2 className="w-3.5 h-3.5" /> Vos coordonnées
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
                                    <a href={`/api/admin/refunds/${r.id}/pdf?download=1`} onClick={() => setTimeout(load, 1500)} className={`${pill} bg-[#E1567A] text-white hover:bg-[#c94567]`}><Download className="w-3.5 h-3.5" /> PDF</a>
                                    <button type="button" onClick={() => setStatus(r, 'sent', `${r.clientName} : marqué comme envoyé`)} className={`${pill} bg-white border border-stone-200 text-stone-700 hover:border-stone-300`}><Check className="w-3.5 h-3.5" /> Envoyé</button>
                                    {data.mailLive ? (
                                        <button type="button" onClick={() => setSending(r)} className={`${pill} bg-white border border-stone-200 text-stone-700 hover:border-stone-300`}><Mail className="w-3.5 h-3.5" /> E-mail</button>
                                    ) : (
                                        <span title="Bientôt : l’e-mail partira directement de l’app" className={`${pill} bg-stone-100 text-stone-400 cursor-not-allowed`}><Mail className="w-3.5 h-3.5" /> E-mail <Soon /></span>
                                    )}
                                </>
                            ), r.pdfDownloadedAt ? `PDF téléchargé ${shortWhen(r.pdfDownloadedAt)}` : 'PDF pas encore téléchargé'))}
                        </div>
                        <p className="t-meta px-1">Téléchargez le PDF, envoyez-le au client, puis touchez « Envoyé ».</p>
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
                <ReadyDialog refund={ready} mailLive={data.mailLive} onClose={() => { setReady(null); load(); }}
                    onEdit={() => { const r = ready; setReady(null); setEditing(rowOf(r)); }}
                    onEmail={() => { const r = ready; setReady(null); setSending(r); }}
                    onSent={async () => { const r = ready; setReady(null); await setStatus(r, 'sent', `${r.clientName} : marqué comme envoyé`); }} />
            )}
            {sending && (
                <SendDialog refund={sending} data={data} onClose={() => setSending(null)}
                    onSent={(test, manual) => {
                        setSending(null);
                        showToast(manual ? 'Marqué comme envoyé' : test ? 'Aperçu de test : rien n’est parti, marqué comme envoyé' : 'E-mail envoyé avec le PDF', 'check');
                        load();
                    }} />
            )}
            {settingsOpen && <SettingsDialog settings={data.settings} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); showToast('Coordonnées enregistrées', 'check'); load(); }} />}
            {toastElement}
            {confirmDialog}
        </div>
    );
}

// ---------------------------------------------------------------- the receipt and the amount

function TicketDialog({ row, onClose, onSaved, onDelete }: {
    row: Row;
    onClose: () => void;
    onSaved: (id: string, thenSend: boolean) => void;
    onDelete: (refund: Refund) => void;
}) {
    const r = row.refund;
    const [photo, setPhoto] = useState<string | null>(null);
    const [reading, setReading] = useState(false);
    const [guess, setGuess] = useState<ReceiptGuess | null>(null);
    const [amount, setAmount] = useState(toField(r?.groceriesAmount));
    const [shop, setShop] = useState(r?.shop || '');
    const [pastry, setPastry] = useState(toField(r?.pastryAmount));
    const [travel, setTravel] = useState(toField(r?.travelAmount));
    const [email, setEmail] = useState(r?.clientEmail || row.clientEmail);
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const cameraRef = useRef<HTMLInputElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    // Phone: the camera first. Computer: drop or pick the file downloaded later in the day.
    const [phone, setPhone] = useState(false);
    useEffect(() => { setPhone(window.matchMedia('(pointer: coarse)').matches); }, []);

    const groceries = parseAmount(amount);
    const total = (groceries || 0) + (parseAmount(pastry) || 0) + (parseAmount(travel) || 0);

    const onFile = async (file: File | undefined) => {
        if (!file) return;
        setProblem(null);
        try {
            setReading(true);
            const small = await prepareReceipt(file);
            setPhoto(small);
            setReading(true);
            const g = await readReceipt(small).catch(() => null);
            setGuess(g);
            if (g?.total != null && !amount) setAmount(toField(g.total));
            if (g?.shop && !shop) setShop(g.shop);
        } catch (e) {
            setProblem(e instanceof Error ? e.message : 'Photo illisible');
        } finally {
            setReading(false);
        }
    };

    // Computer: a screenshot or copied image can simply be pasted (Ctrl / Cmd + V)
    useEffect(() => {
        const paste = (e: ClipboardEvent) => {
            const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/') || f.type === 'application/pdf');
            if (file) { e.preventDefault(); onFile(file); }
        };
        window.addEventListener('paste', paste);
        return () => window.removeEventListener('paste', paste);
    });

    const save = async (thenSend: boolean) => {
        if (groceries === null) { setProblem('Indiquez le montant des courses.'); return; }
        setSaving(true);
        setProblem(null);
        try {
            const res = await fetch('/api/admin/refunds', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId: row.sessionId, groceriesAmount: groceries, pastryAmount: parseAmount(pastry), travelAmount: parseAmount(travel), shop, clientEmail: email, receipt: photo })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Enregistrement impossible');
            onSaved(d.id, thenSend);
        } catch (e) {
            setProblem(e instanceof Error ? e.message : 'Enregistrement impossible');
            setSaving(false);
        }
    };

    const extra = (label: string, value: string, set: (v: string) => void) => (
        <div className="flex items-center gap-3">
            <label className="flex-1 flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={value !== ''} onChange={e => set(e.target.checked ? '0,00' : '')} className="w-4 h-4 accent-[#E1567A]" />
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
            <DialogContent className="sm:max-w-md bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">Courses de {row.clientName}</DialogTitle>
                    <p className="t-meta text-left">Séance du {dayLabel(row.sessionDate)}{row.timeSlot ? ` · ${row.timeSlot}` : ''}</p>
                </DialogHeader>

                <div className="space-y-5">
                    {/* The photo */}
                    <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
                    <input ref={fileRef} type="file" accept="image/*,application/pdf,.heic,.heif" className="hidden" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
                    {photo ? (
                        <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo} alt="Ticket de caisse" className="w-16 h-20 object-cover rounded-xl border border-stone-200" />
                            <div className="flex-1 text-sm">
                                {reading ? <span className="flex items-center gap-2 text-stone-600"><Loader2 className="w-4 h-4 animate-spin" /> Lecture du ticket…</span>
                                    : guess?.total != null ? (
                                        <span className={`flex items-start gap-1.5 ${guess.sure ? 'text-emerald-700' : 'text-amber-700'}`}>
                                            <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                                            {guess.sure ? `Lu sur le ticket : ${euros(guess.total)}. Vérifiez le montant.` : `Lu sur le ticket : ${euros(guess.total)}, à vérifier.`}
                                        </span>
                                    ) : <span className="text-stone-500">Montant non lu : tapez-le ci-dessous.</span>}
                                <button type="button" onClick={() => (phone ? cameraRef : fileRef).current?.click()} className="mt-1 text-xs font-semibold text-stone-500 underline">{phone ? 'Reprendre la photo' : 'Changer de fichier'}</button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {phone ? (
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" onClick={() => cameraRef.current?.click()} className="h-24 rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/50 text-[#c94567] text-sm font-semibold flex flex-col items-center justify-center gap-1.5 hover:bg-rose-50">
                                        <Camera className="w-6 h-6" /> Prendre le ticket
                                    </button>
                                    <button type="button" onClick={() => fileRef.current?.click()} className="h-24 rounded-2xl border-2 border-dashed border-stone-200 text-stone-600 text-sm font-semibold flex flex-col items-center justify-center gap-1.5 hover:bg-stone-50">
                                        <ImageUp className="w-6 h-6" /> Photo ou PDF
                                    </button>
                                </div>
                            ) : (
                                <button type="button" onClick={() => fileRef.current?.click()}
                                    onDragOver={e => { e.preventDefault(); setDragging(true); }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={e => { e.preventDefault(); setDragging(false); onFile(e.dataTransfer.files?.[0]); }}
                                    className={`w-full h-32 rounded-2xl border-2 border-dashed text-sm flex flex-col items-center justify-center gap-1.5 transition-colors ${
                                        dragging ? 'border-[#E1567A] bg-rose-50 text-[#c94567]' : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                                    }`}>
                                    {reading ? <Loader2 className="w-6 h-6 animate-spin" /> : <ImageUp className="w-6 h-6" />}
                                    <span className="font-semibold">{reading ? 'Ouverture du ticket…' : 'Glissez le ticket ici'}</span>
                                    <span className="t-meta">ou cliquez pour le choisir · photo ou PDF · Ctrl+V pour coller</span>
                                </button>
                            )}
                            {r?.hasReceipt && <p className="text-xs text-stone-500 flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600" /> Un ticket est déjà enregistré.</p>}
                        </div>
                    )}

                    {/* The amounts */}
                    <div className="space-y-3">
                        <div className="grid grid-cols-[1fr_8rem] gap-2 items-end">
                            <label className="space-y-1">
                                <span className="text-xs font-semibold text-stone-600">Magasin</span>
                                <input value={shop} onChange={e => setShop(e.target.value)} placeholder="Grand Frais"
                                    className="w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]" />
                            </label>
                            <label className="space-y-1">
                                <span className="text-xs font-semibold text-stone-600">Courses</span>
                                <span className="relative block">
                                    <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00"
                                        className="w-full h-11 rounded-xl border border-stone-300 pl-3 pr-7 text-right text-[15px] font-semibold tabular-nums focus:outline-none focus:border-[#E1567A]" />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">€</span>
                                </span>
                            </label>
                        </div>
                        {extra('Option pâtisserie', pastry, setPastry)}
                        {extra('Frais de déplacement', travel, setTravel)}
                        <div className="flex items-center justify-between border-t border-stone-100 pt-3">
                            <span className="text-sm font-semibold text-stone-700">Total à rembourser</span>
                            <span className="text-lg font-bold text-stone-900 tabular-nums">{euros(total)}</span>
                        </div>
                    </div>

                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">E-mail du client</span>
                        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="client@exemple.fr"
                            className="w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]" />
                    </label>

                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}

                    <div className="space-y-2">
                        <button type="button" disabled={saving || reading || groceries === null} onClick={() => save(true)}
                            className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Créer le PDF
                        </button>
                        <div className="flex items-center justify-between">
                            <button type="button" disabled={saving || reading || groceries === null} onClick={() => save(false)} className="text-sm font-semibold text-stone-500 hover:text-stone-800 disabled:text-stone-300">
                                Enregistrer seulement
                            </button>
                            {r && (
                                <button type="button" onClick={() => onDelete(r)} className="text-sm text-stone-400 hover:text-red-600 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Supprimer</button>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- the e-mail

function SendDialog({ refund, data, onClose, onSent }: { refund: Refund; data: Data; onClose: () => void; onSent: (test: boolean, manual: boolean) => void }) {
    const [to, setTo] = useState(refund.clientEmail);
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    useEffect(() => {
        fetch(`/api/admin/refunds/${refund.id}`, { cache: 'no-store' }).then(r => r.json()).then(d => {
            setSubject(d.subject || '');
            setMessage(d.message || '');
            if (d.to) setTo(t => t || d.to);
        }).catch(() => undefined);
    }, [refund.id]);

    const canSend = data.sendConfigured || data.testMode;
    const send = async () => {
        setBusy(true);
        setProblem(null);
        try {
            const res = await fetch(`/api/admin/refunds/${refund.id}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'send', to, subject, message })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Envoi impossible');
            onSent(Boolean(d.test), false);
        } catch (e) {
            setProblem(e instanceof Error ? e.message : 'Envoi impossible');
            setBusy(false);
        }
    };
    const markSent = async () => {
        setBusy(true);
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'sent' }) });
        if (res.ok) onSent(false, true); else { setProblem('Impossible'); setBusy(false); }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">E-mail à {refund.clientName}</DialogTitle>
                    <p className="t-meta text-left">{euros(refund.total)} · séance du {dayLabel(refund.sessionDate)}</p>
                </DialogHeader>
                <div className="space-y-3">
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">À</span>
                        <input type="email" value={to} onChange={e => setTo(e.target.value)} placeholder="client@exemple.fr"
                            className="w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]" />
                    </label>
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Objet</span>
                        <input value={subject} onChange={e => setSubject(e.target.value)}
                            className="w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]" />
                    </label>
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Message</span>
                        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={9}
                            className="w-full rounded-xl border border-stone-200 p-3 text-[15px] leading-relaxed focus:outline-none focus:border-[#E1567A] resize-none" />
                    </label>
                    <a href={`/api/admin/refunds/${refund.id}/pdf`} target="_blank" rel="noreferrer"
                        className="flex items-center gap-3 rounded-2xl border border-stone-200 p-3 hover:border-stone-300">
                        <span className="w-10 h-10 rounded-xl bg-rose-50 text-[#E1567A] flex items-center justify-center"><FileText className="w-5 h-5" /></span>
                        <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-stone-900">Pièce jointe : demande de remboursement</span>
                            <span className="block t-meta">PDF{refund.hasReceipt ? ' avec le ticket de caisse' : ''} · voir</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-stone-300" />
                    </a>
                    {!canSend && (
                        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                            Gmail n’est pas connecté à l’app. <a href="/admin/emails" className="font-semibold underline">Connecter Gmail</a> (une seule fois), ou téléchargez le PDF, envoyez-le vous-même, puis touchez « Je l’ai envoyé ».
                        </p>
                    )}
                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}
                    {canSend ? (
                        <div className="space-y-1.5">
                            <button type="button" disabled={busy || !to} onClick={send}
                                className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Envoyer
                            </button>
                            <p className="t-meta text-center">{data.sendFrom ? `Depuis ${data.sendFrom}` : 'Aperçu de test : rien ne part'}</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-2">
                            <a href={`/api/admin/refunds/${refund.id}/pdf?download=1`} className="h-12 rounded-full border border-stone-300 text-sm font-semibold text-stone-800 flex items-center justify-center gap-2"><FileText className="w-4 h-4" /> Télécharger</a>
                            <button type="button" disabled={busy} onClick={markSent} className="h-12 rounded-full bg-stone-900 text-white text-sm font-semibold flex items-center justify-center gap-2"><Check className="w-4 h-4" /> Je l’ai envoyé</button>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- her details on the document

function SettingsDialog({ settings, onClose, onSaved }: { settings: Settings; onClose: () => void; onSaved: () => void }) {
    const [s, setS] = useState(settings);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const field = (key: keyof Settings, label: string, placeholder = '') => (
        <label className="block space-y-1">
            <span className="text-xs font-semibold text-stone-600">{label}</span>
            <input value={s[key]} onChange={e => setS({ ...s, [key]: e.target.value })} placeholder={placeholder}
                className="w-full h-11 rounded-xl border border-stone-200 px-3 text-[15px] focus:outline-none focus:border-[#E1567A]" />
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
                    <DialogTitle className="t-card-title text-left">Vos coordonnées sur le document</DialogTitle>
                    <p className="t-meta text-left">Une seule fois : elles sont reprises sur chaque demande de remboursement.</p>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                        {field('signatureName', 'Signature', 'Elisa Curtelin')}
                        {field('phone', 'Téléphone')}
                    </div>
                    {field('address', 'Adresse')}
                    {field('contactEmail', 'E-mail')}
                    <p className="t-label pt-2">Compte bancaire</p>
                    {field('legalName', 'Titulaire du compte', 'ELISA CAMILLE CURTELIN')}
                    <div className="grid sm:grid-cols-[1fr_9rem] gap-3">
                        {field('iban', 'IBAN', 'FR76 …')}
                        {field('bic', 'BIC')}
                    </div>
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Délai de paiement et retard</span>
                        <textarea value={s.terms} onChange={e => setS({ ...s, terms: e.target.value })} rows={6}
                            className="w-full rounded-xl border border-stone-200 p-3 text-sm leading-relaxed focus:outline-none focus:border-[#E1567A]" />
                        <span className="block t-meta">« - » au début d’une ligne = une puce · **texte** = en gras.</span>
                    </label>
                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}
                    <button type="button" disabled={busy} onClick={save} className="w-full h-12 rounded-full bg-stone-900 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- the PDF is ready

function ReadyDialog({ refund, mailLive, onClose, onEdit, onEmail, onSent }: {
    refund: Refund; mailLive: boolean; onClose: () => void; onEdit: () => void; onEmail: () => void; onSent: () => void;
}) {
    const [downloaded, setDownloaded] = useState(Boolean(refund.pdfDownloadedAt));
    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-sm bg-white rounded-3xl p-6">
                <DialogHeader>
                    <span className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-1"><FileText className="w-6 h-6" /></span>
                    <DialogTitle className="t-card-title text-left">PDF de {refund.clientName}</DialogTitle>
                    <p className="t-meta text-left">
                        {euros(refund.total)} · séance du {dayLabel(refund.sessionDate)}
                        {refund.status === 'sent' ? ' · envoyé' : refund.status === 'paid' ? ' · payé' : ''}
                    </p>
                </DialogHeader>
                <div className="space-y-2">
                    <a href={`/api/admin/refunds/${refund.id}/pdf?download=1`} onClick={() => setDownloaded(true)}
                        className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold flex items-center justify-center gap-2 hover:bg-[#c94567]">
                        <Download className="w-4 h-4" /> Télécharger le PDF
                    </a>
                    <a href={`/api/admin/refunds/${refund.id}/pdf`} target="_blank" rel="noreferrer" onClick={() => setDownloaded(true)}
                        className="w-full h-11 rounded-full border border-stone-200 text-sm font-semibold text-stone-700 flex items-center justify-center gap-2 hover:border-stone-300">
                        <FileText className="w-4 h-4" /> Voir le PDF
                    </a>
                    {mailLive ? (
                        <button type="button" onClick={onEmail} className="w-full h-11 rounded-full border border-stone-200 text-sm font-semibold text-stone-700 flex items-center justify-center gap-2 hover:border-stone-300">
                            <Mail className="w-4 h-4" /> Envoyer par e-mail
                        </button>
                    ) : (
                        <span className="w-full h-11 rounded-full bg-stone-100 text-sm font-semibold text-stone-400 flex items-center justify-center gap-2 cursor-not-allowed">
                            <Mail className="w-4 h-4" /> Envoyer par e-mail <Soon />
                        </span>
                    )}
                    {refund.status === 'draft' && (
                        <button type="button" onClick={onSent} className={`w-full h-11 rounded-full text-sm font-semibold flex items-center justify-center gap-2 ${downloaded ? 'bg-stone-900 text-white' : 'text-stone-500 hover:text-stone-800'}`}>
                            <Check className="w-4 h-4" /> Je l’ai envoyé au client
                        </button>
                    )}
                    <button type="button" onClick={onEdit} className="w-full text-xs font-semibold text-stone-400 hover:text-stone-700 pt-1">Modifier le montant ou le ticket</button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
