'use client';

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, Download, ExternalLink, Loader2, Pencil, Share2 } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';
import TicketDialog from '@/components/admin/refunds/TicketDialog';
import DetailsDialog from '@/components/admin/apres/DetailsDialog';
import { ApproveAll, DishList, WeekNote, type Dish, type Note } from '@/components/admin/apres/DishGuide';
import { euros, type Refund, type Row } from '@/components/admin/refunds/shared';

interface Data {
    owner: boolean;
    groceries: boolean;
    session: { id: string; dateIso: string; timeSlot: string; clientName: string; clientId: string; travelFee: number | null };
    week: { start: string; label: string };
    dishes: Dish[];
    note: Note;
    closing: string;
    refund: Refund | null;
    bank: { missing: string[]; mine: boolean; name: string | null } | null;
}

const longDate = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};

/** The PDFs as files (to share them from a phone), named as the server names them. */
async function asFiles(urls: string[]): Promise<File[]> {
    return Promise.all(urls.map(async url => {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('PDF indisponible');
        const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'document.pdf';
        return new File([await res.blob()], name, { type: 'application/pdf' });
    }));
}
function download(urls: string[]) {
    urls.forEach((url, i) => setTimeout(() => {
        const a = document.createElement('a');
        a.href = url;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }, i * 700));
}

/** A step of the page: its number (a tick once done), a title, then what to do. */
function Step({ n, done, title, side, last, children }: { n: number; done: boolean; title: string; side?: React.ReactNode; last?: boolean; children: React.ReactNode }) {
    return (
        <li className="relative pl-11 sm:pl-12 pb-10">
            {!last && <span aria-hidden className="absolute left-[15px] top-10 bottom-2 w-px bg-stone-200" />}
            <span className={`absolute left-0 top-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-white border-2 border-stone-900 text-stone-900'}`}>
                {done ? <Check className="w-4 h-4" strokeWidth={3} /> : n}
            </span>
            <div className="flex items-center justify-between gap-3 min-h-8">
                <h2 className="font-serif text-xl font-semibold text-stone-900 leading-tight">{title}</h2>
                {side}
            </div>
            <div className="mt-3 space-y-4">{children}</div>
        </li>
    );
}

const ghost = 'h-11 px-5 rounded-full border border-stone-300 bg-white text-[15px] font-semibold text-stone-700 hover:border-stone-400 inline-flex items-center gap-2';

/**
 * After one session: what the client gets, step by step.
 *   1. the reheating guide of their dishes (a new dish: a look, then « C'est bon »)
 *   2. the grocery receipt in photo (if the business does the groceries)
 *   3. the PDFs, shared from the phone (WhatsApp…) or downloaded
 *   4. « Payé » when the transfer arrives
 */
export default function SessionAfter({ params }: { params: Promise<{ sessionId: string }> }) {
    const { sessionId } = use(params);
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ticket, setTicket] = useState(false);
    const [details, setDetails] = useState(false);
    const [sent, setSent] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [paying, setPaying] = useState(false);
    const [version, setVersion] = useState(0); // any change: the PDFs are made again
    const [canShare, setCanShare] = useState(false);
    const files = useRef<Promise<File[]> | null>(null);
    const { showToast, toastElement } = useToast();
    const { confirm, confirmDialog } = useConfirm();

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/admin/apres-seance/${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, [sessionId]);
    useEffect(() => { load(); }, [load]);
    const changed = async () => { setVersion(v => v + 1); setSent(false); await load(); };

    // Phones can hand the PDFs straight to WhatsApp, Messages, Mail…
    useEffect(() => {
        try {
            setCanShare(Boolean(navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })));
        } catch { setCanShare(false); }
    }, []);

    const refund = data?.groceries ? data.refund : null;
    const guideUrl = `/api/admin/apres-seance/${encodeURIComponent(sessionId)}/guide/pdf`;
    const refundUrl = refund ? `/api/admin/refunds/${refund.id}/pdf` : null;
    const urls = useMemo(() => [`${guideUrl}?download=1`, ...(refundUrl ? [`${refundUrl}?download=1`] : [])], [guideUrl, refundUrl]);

    // Made ahead, so « Partager » opens the share sheet at once (phones only allow it right after the tap)
    useEffect(() => {
        if (!canShare || !data?.dishes.length) { files.current = null; return; }
        const p = asFiles(urls);
        p.catch(() => undefined);
        files.current = p;
    }, [canShare, urls, version, data?.dishes.length]);

    const share = async () => {
        setSharing(true);
        try {
            const list = await (files.current || asFiles(urls));
            await navigator.share({ files: list, title: `Documents pour ${data!.session.clientName}` });
            setSent(true);
        } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return; // closed the share sheet
            download(urls);
            setSent(true);
        } finally {
            setSharing(false);
        }
    };

    const saveGuide = async (body: object, message: string) => {
        const res = await fetch('/api/admin/guide', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const r = await res.json().catch(() => ({}));
        if (!res.ok) { showToast(r.error || 'Enregistrement impossible', 'error'); return false; }
        showToast(message, 'check');
        await changed();
        return true;
    };
    const saveDish = (d: Dish) => saveGuide({ dish: { name: d.name, card: { methods: d.methods, fridgeText: d.fridgeText, freezable: d.freezable, freezeText: d.freezeText, warning: d.warning } } }, `« ${d.name} » est prêt`);
    const previousNote = async (): Promise<Note | null> => {
        if (!data) return null;
        const prev = new Date(Date.parse(`${data.week.start}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
        const r = await fetch(`/api/admin/guide?week=${prev}`, { cache: 'no-store' }).then(x => x.json()).catch(() => null);
        if (!r?.week?.tips?.length) { showToast('Pas de conseil la semaine dernière : écrivez-en un nouveau.', 'error'); return null; }
        return r.week;
    };

    const setPaid = async (paid: boolean) => {
        if (!refund) return;
        setPaying(true);
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: paid ? 'paid' : 'draft' }) });
        setPaying(false);
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        showToast(paid ? 'Courses remboursées' : 'Remis en attente', 'check');
        await load();
    };
    const removeRefund = async (r: Refund) => {
        if (!(await confirm({ title: 'Supprimer ce remboursement ?', description: 'Le montant et la photo du ticket sont effacés.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
        const res = await fetch(`/api/admin/refunds/${r.id}`, { method: 'DELETE' });
        if (!res.ok) { showToast((await res.json().catch(() => ({}))).error || 'Impossible', 'error'); return; }
        setTicket(false);
        await changed();
    };

    const back = { backHref: '/admin/apres-seance', backLabel: 'Après la séance' };
    if (!data) {
        return (
            <div className="min-h-screen bg-[#FAFAF9]">
                <AdminPageHeader title="Après la séance" {...back} />
                <div className="max-w-2xl mx-auto px-4">
                    {error ? <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-sm">{error}</div>
                        : <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}
                </div>
            </div>
        );
    }

    const { session, dishes, groceries } = data;
    const who = session.clientName;
    const toCheck = dishes.filter(d => d.source === 'template').length;
    const guideDone = dishes.length > 0 && toCheck === 0;
    const paid = refund?.status === 'paid';
    const row: Row = {
        sessionId: session.id, sessionDate: session.dateIso, timeSlot: session.timeSlot, clientId: session.clientId, clientName: session.clientName,
        clientEmail: '', assignedTo: null, refund
    };
    const bankNeeded = groceries && data.bank && data.bank.missing.length > 0;
    let n = 0;

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-16">
            <AdminPageHeader title={session.clientName} meta={`${longDate(session.dateIso)}${session.timeSlot ? ` · ${session.timeSlot.toLowerCase()}` : ''}`} {...back} />

            <ol className="max-w-2xl mx-auto px-4">
                {/* 1 · The reheating guide */}
                <Step n={++n} done={guideDone} title="Guide de réchauffage"
                    side={dishes.length > 0 && <a href={guideUrl} target="_blank" rel="noreferrer" className="shrink-0 text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1"><ExternalLink className="w-4 h-4" /> Voir</a>}>
                    {dishes.length === 0 ? (
                        <p className="text-[15px] text-stone-600">Aucun plat pour cette séance : {who} n’a pas encore choisi ses plats, ou la séance n’est liée à aucun client.</p>
                    ) : (
                        <>
                            <p className="text-[15px] text-stone-600">
                                {toCheck === 0
                                    ? `Comment garder et réchauffer ses ${dishes.length} plats. Tout est prêt.`
                                    : `${toCheck === 1 ? '1 nouveau plat' : `${toCheck} nouveaux plats`} à vérifier. Une fois validé, le plat revient tout seul les prochaines fois.`}
                            </p>
                            {toCheck > 0 && <ApproveAll onApprove={() => saveGuide({ approveWeek: data.week.start, sessionId }, 'Tout le menu est validé')} />}
                            <DishList key={String(toCheck === 0)} dishes={dishes} onSave={saveDish} />
                            {data.owner && (
                                <div className="pt-1">
                                    <WeekNote weekStart={data.week.start} note={data.note} closing={data.closing} onSave={saveGuide} onLoadPrevious={previousNote} />
                                </div>
                            )}
                        </>
                    )}
                </Step>

                {/* 2 · The grocery receipt */}
                {groceries && (
                    <Step n={++n} done={Boolean(refund)} title="Ticket de courses"
                        side={refund && <a href={refundUrl!} target="_blank" rel="noreferrer" className="shrink-0 text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1"><ExternalLink className="w-4 h-4" /> Voir</a>}>
                        {refund ? (
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-[15px] text-stone-700">
                                    <span className="font-semibold text-stone-900">{euros(refund.total)}</span>
                                    {' · '}{refund.receipts.length > 1 ? `${refund.receipts.length} tickets` : refund.receipts[0]?.shop || '1 ticket'}
                                </p>
                                <button type="button" onClick={() => setTicket(true)} className="text-sm font-semibold text-stone-600 hover:text-stone-900 flex items-center gap-1"><Pencil className="w-4 h-4" /> Modifier</button>
                            </div>
                        ) : (
                            <>
                                <button type="button" onClick={() => setTicket(true)} className="h-12 px-6 rounded-full bg-[#E1567A] hover:bg-[#c94567] text-white text-[15px] font-semibold inline-flex items-center gap-2">
                                    <Camera className="w-5 h-5" /> Prendre le ticket en photo
                                </button>
                                <p className="text-sm text-stone-500">Le montant se remplit tout seul. Plusieurs tickets : ajoutez-les tous.</p>
                            </>
                        )}
                        {bankNeeded && (
                            data.bank!.mine ? (
                                <button type="button" onClick={() => setDetails(true)} className="w-full text-left flex items-start gap-2 text-sm text-amber-900">
                                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                                    <span>Pour que {who} vous rembourse, ajoutez une fois vos coordonnées bancaires. <span className="font-semibold underline underline-offset-2">Ajouter</span></span>
                                </button>
                            ) : (
                                <p className="flex items-start gap-2 text-sm text-amber-900"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />{data.bank!.name || 'Le chef'} n’a pas encore ajouté ses coordonnées bancaires (dans « Mes coordonnées »).</p>
                            )
                        )}
                    </Step>
                )}

                {/* 3 · To the client */}
                <Step n={++n} done={sent} title={`Envoyer à ${who}`} last={!refund}>
                    {dishes.length === 0 ? (
                        <p className="text-[15px] text-stone-500">Le guide sera prêt dès que les plats de la séance seront connus.</p>
                    ) : (
                        <>
                            {canShare ? (
                                <button type="button" disabled={sharing} onClick={share} className="w-full sm:w-auto h-12 px-7 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
                                    {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />} {urls.length > 1 ? 'Partager les 2 PDF' : 'Partager le guide'}
                                </button>
                            ) : (
                                <button type="button" onClick={() => { download(urls); setSent(true); }} className="w-full sm:w-auto h-12 px-7 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2">
                                    <Download className="w-4 h-4" /> {urls.length > 1 ? 'Télécharger les 2 PDF' : 'Télécharger le guide'}
                                </button>
                            )}
                            <p className="text-sm text-stone-500">
                                {canShare ? 'Choisissez WhatsApp, Messages ou Mail.' : 'Puis envoyez-les comme d’habitude (WhatsApp, e-mail…).'}
                                {groceries && !refund && ' Sans ticket, seul le guide part.'}
                            </p>
                            {canShare && <button type="button" onClick={() => { download(urls); setSent(true); }} className="text-sm font-semibold text-stone-500 underline underline-offset-4">Plutôt les télécharger</button>}
                        </>
                    )}
                </Step>

                {/* 4 · The transfer */}
                {refund && (
                    <Step n={++n} done={paid} title="Remboursement" last>
                        {paid ? (
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-[15px] text-stone-700">{who} vous a remboursé {euros(refund.total)}.</p>
                                <button type="button" disabled={paying} onClick={() => setPaid(false)} className="text-sm font-semibold text-stone-400 hover:text-stone-700 underline underline-offset-4">Annuler</button>
                            </div>
                        ) : (
                            <>
                                <p className="text-[15px] text-stone-600">Quand le virement de {euros(refund.total)} arrive :</p>
                                <button type="button" disabled={paying} onClick={() => setPaid(true)} className={ghost}>
                                    {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 text-emerald-600" />} {who} a payé
                                </button>
                            </>
                        )}
                    </Step>
                )}
            </ol>

            {ticket && (
                <TicketDialog row={row} travelFee={session.travelFee} canRemember={data.owner && Boolean(session.clientId)} onClose={() => setTicket(false)} onDelete={removeRefund}
                    onSaved={async (_id, warning) => { setTicket(false); showToast(warning || 'Ticket enregistré', warning ? 'error' : 'check'); await changed(); }} />
            )}
            {details && <DetailsDialog onClose={() => setDetails(false)} onSaved={async () => { setDetails(false); showToast('Coordonnées enregistrées', 'check'); await changed(); }} />}
            {toastElement}
            {confirmDialog}
        </div>
    );
}
