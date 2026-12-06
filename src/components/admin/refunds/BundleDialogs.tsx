'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileText, Flame, Loader2, Mail, Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    dayLabel, euros, inputCls, RecipientsInput, Soon,
    type Data, type Refund, type Settings
} from './shared';

const pdfUrl = (id: string, guide: boolean, download = false) =>
    `/api/admin/refunds/${id}/pdf?${[guide ? 'doc=guide' : '', download ? 'download=1' : ''].filter(Boolean).join('&')}`;

/** The e-mail's subject and words (written by the app, in Elisa's voice). */
function useEmailText(id: string) {
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    useEffect(() => {
        fetch(`/api/admin/refunds/${id}`, { cache: 'no-store' }).then(r => r.json()).then(d => {
            setSubject(d.subject || '');
            setMessage(d.message || '');
        }).catch(() => undefined);
    }, [id]);
    return { subject, setSubject, message, setMessage };
}

// ---------------------------------------------------------------- the client's guide: ready, or dishes to check

function GuideStatus({ refundId }: { refundId: string }) {
    const [info, setInfo] = useState<{ weekStart: string; dishes: { name: string; source: 'card' | 'template' }[] } | null>(null);
    useEffect(() => {
        fetch(`/api/admin/refunds/${refundId}/guide`, { cache: 'no-store' }).then(r => r.json()).then(d => setInfo(d.dishes ? d : { weekStart: '', dishes: [] })).catch(() => setInfo({ weekStart: '', dishes: [] }));
    }, [refundId]);
    if (!info) return null;
    const toCheck = info.dishes.filter(d => d.source === 'template');
    const link = `/admin/guide${info.weekStart ? `?week=${info.weekStart}` : ''}`;
    if (!info.dishes.length) return <p className="t-meta px-1">Aucun plat trouvé pour cette séance : le guide sera vide.</p>;
    return toCheck.length ? (
        <a href={link} className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 hover:border-amber-300">
            <Flame className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span><strong>{toCheck.length} plat{toCheck.length > 1 ? 's' : ''} à vérifier</strong> dans le guide ({toCheck.map(d => d.name).join(', ')}). Ouvrir le guide de la semaine →</span>
        </a>
    ) : (
        <a href={link} className="flex items-center gap-1.5 px-1 text-xs font-semibold text-emerald-700 hover:underline"><Check className="w-3.5 h-3.5" /> Guide prêt : {info.dishes.length} plat{info.dishes.length > 1 ? 's' : ''}</a>
    );
}

// ---------------------------------------------------------------- the documents are ready

/**
 * Everything that goes to the client after a session, in one place: the refund (with its
 * receipts) and the reheating guide, who it goes to, and how to send it.
 */
export function ReadyDialog({ refund, data, onClose, onEdit, onEmail, onSent, onRecipients }: {
    refund: Refund; data: Data; onClose: () => void; onEdit: () => void; onEmail: () => void; onSent: () => void;
    onRecipients: (r: string[]) => void;
}) {
    const [recipients, setRecipients] = useState(refund.recipients);
    const [downloaded, setDownloaded] = useState(Boolean(refund.pdfDownloadedAt));
    const [copied, setCopied] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [canShare, setCanShare] = useState(false);
    const { subject, message } = useEmailText(refund.id);
    useEffect(() => {
        try { setCanShare(window.matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })); } catch { /* not supported */ }
    }, []);

    const changeRecipients = async (next: string[]) => {
        setRecipients(next);
        const res = await fetch(`/api/admin/refunds/${refund.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipients: next }) });
        if (res.ok) onRecipients(next);
    };

    // Gmail on the computer: a new e-mail with the addresses, subject and words filled in
    const gmailUrl = `https://mail.google.com/mail/?${new URLSearchParams({ view: 'cm', fs: '1', to: recipients.join(','), su: subject, body: message, ...(data.settings.contactEmail ? { authuser: data.settings.contactEmail } : {}) })}`;

    // Phone: share both PDFs to the Gmail app (or WhatsApp…), with the words
    const share = async () => {
        setSharing(true);
        try {
            const [a, b] = await Promise.all([fetch(pdfUrl(refund.id, false)), fetch(pdfUrl(refund.id, true))]);
            const name = (res: Response, fallback: string) => /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || fallback;
            const files = [new File([await a.blob()], name(a, 'Remboursement.pdf'), { type: 'application/pdf' }), new File([await b.blob()], name(b, 'Guide.pdf'), { type: 'application/pdf' })];
            setDownloaded(true);
            await navigator.share({ files, title: subject, text: message });
        } catch { /* cancelled */ } finally { setSharing(false); }
    };
    const copyAddresses = async () => {
        try { await navigator.clipboard.writeText(recipients.join(', ')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* no clipboard */ }
    };

    const doc = (guide: boolean) => (
        <div className="flex items-center gap-3 rounded-2xl border border-stone-200 p-3">
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${guide ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-[#E1567A]'}`}>
                {guide ? <Flame className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </span>
            <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-stone-900">{guide ? 'Guide de réchauffage' : 'Demande de remboursement'}</span>
                <span className="block t-meta">{guide ? 'Les plats de la séance, conservation et réchauffage' : `${euros(refund.total)} · ${refund.receipts.length > 1 ? `${refund.receipts.length} tickets joints` : 'ticket joint'}`}</span>
            </span>
            <a href={pdfUrl(refund.id, guide)} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-full border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1 hover:border-stone-300"><ExternalLink className="w-3.5 h-3.5" /> Voir</a>
            <a href={pdfUrl(refund.id, guide, true)} onClick={() => !guide && setDownloaded(true)} aria-label="Télécharger" className="w-9 h-9 rounded-full bg-[#E1567A] text-white flex items-center justify-center hover:bg-[#c94567]"><Download className="w-4 h-4" /></a>
        </div>
    );

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">Envoi pour {refund.clientName}</DialogTitle>
                    <p className="t-meta text-left">
                        Séance du {dayLabel(refund.sessionDate)} · {euros(refund.total)}
                        {refund.status === 'sent' ? ' · envoyé' : refund.status === 'paid' ? ' · payé' : ''}
                    </p>
                </DialogHeader>
                <div className="space-y-5">
                    <section className="space-y-2">
                        <p className="t-label">Documents</p>
                        {doc(false)}
                        {doc(true)}
                        <GuideStatus refundId={refund.id} />
                    </section>

                    <section className="space-y-1.5">
                        <p className="t-label">À envoyer à</p>
                        <RecipientsInput value={recipients} onChange={changeRecipients} />
                    </section>

                    <section className="space-y-2">
                        {data.mailLive ? (
                            <button type="button" disabled={!recipients.length} onClick={onEmail}
                                className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2 hover:bg-[#c94567]">
                                <Mail className="w-4 h-4" /> Envoyer l’e-mail avec les 2 PDF
                            </button>
                        ) : (
                            <>
                                {canShare ? (
                                    <button type="button" disabled={sharing} onClick={share}
                                        className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold flex items-center justify-center gap-2">
                                        {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />} Partager les 2 PDF (Gmail…)
                                    </button>
                                ) : (
                                    <a href={gmailUrl} target="_blank" rel="noreferrer"
                                        className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold flex items-center justify-center gap-2 hover:bg-[#c94567]">
                                        <Mail className="w-4 h-4" /> Écrire l’e-mail dans Gmail
                                    </a>
                                )}
                                <p className="t-meta text-center">
                                    {canShare ? 'Choisissez Gmail, puis collez les adresses.' : 'Adresses, objet et message déjà remplis : joignez les 2 PDF téléchargés.'}
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-2">
                                    <button type="button" disabled={!recipients.length} onClick={copyAddresses} className="h-9 px-3.5 rounded-full border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1.5 hover:border-stone-300">
                                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copiées' : 'Copier les adresses'}
                                    </button>
                                    <span title="Bientôt : l’e-mail partira directement de l’app" className="h-9 px-3.5 rounded-full bg-stone-100 text-xs font-semibold text-stone-400 flex items-center gap-1.5 cursor-not-allowed">
                                        <Mail className="w-3.5 h-3.5" /> Envoi direct <Soon />
                                    </span>
                                </div>
                            </>
                        )}
                        {refund.status === 'draft' && (
                            <button type="button" onClick={onSent} className={`w-full h-11 rounded-full text-sm font-semibold flex items-center justify-center gap-2 ${downloaded ? 'bg-stone-900 text-white' : 'text-stone-500 hover:text-stone-800'}`}>
                                <Check className="w-4 h-4" /> Je l’ai envoyé au client
                            </button>
                        )}
                        <button type="button" onClick={onEdit} className="w-full text-xs font-semibold text-stone-400 hover:text-stone-700 pt-1">Modifier les tickets ou le montant</button>
                    </section>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- the e-mail (when sending from the app is on)

export function SendDialog({ refund, data, onClose, onSent }: { refund: Refund; data: Data; onClose: () => void; onSent: (test: boolean) => void }) {
    const [to, setTo] = useState(refund.recipients);
    const { subject, setSubject, message, setMessage } = useEmailText(refund.id);
    const [withGuide, setWithGuide] = useState(true);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    const send = async () => {
        setBusy(true);
        setProblem(null);
        try {
            const res = await fetch(`/api/admin/refunds/${refund.id}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'send', to, subject, message, withGuide })
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Envoi impossible');
            onSent(Boolean(d.test));
        } catch (e) {
            setProblem(e instanceof Error ? e.message : 'Envoi impossible');
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="t-card-title text-left">E-mail à {refund.clientName}</DialogTitle>
                    <p className="t-meta text-left">{euros(refund.total)} · séance du {dayLabel(refund.sessionDate)}</p>
                </DialogHeader>
                <div className="space-y-3">
                    <label className="block space-y-1"><span className="text-xs font-semibold text-stone-600">À</span><RecipientsInput value={to} onChange={setTo} /></label>
                    <label className="block space-y-1"><span className="text-xs font-semibold text-stone-600">Objet</span><input value={subject} onChange={e => setSubject(e.target.value)} className={inputCls} /></label>
                    <label className="block space-y-1">
                        <span className="text-xs font-semibold text-stone-600">Message</span>
                        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={8} className="w-full rounded-xl border border-stone-200 p-3 text-[15px] leading-relaxed focus:outline-none focus:border-[#E1567A] resize-none" />
                    </label>
                    <div className="rounded-2xl border border-stone-200 divide-y divide-stone-100">
                        <p className="flex items-center gap-2 p-3 text-sm"><FileText className="w-4 h-4 text-[#E1567A]" /> Demande de remboursement <span className="t-meta">avec {refund.receipts.length > 1 ? `${refund.receipts.length} tickets` : 'le ticket'}</span></p>
                        <label className="flex items-center gap-2 p-3 text-sm cursor-pointer">
                            <input type="checkbox" checked={withGuide} onChange={e => setWithGuide(e.target.checked)} className="w-4 h-4 accent-[#E1567A]" />
                            <Flame className="w-4 h-4 text-amber-600" /> Guide de réchauffage
                        </label>
                    </div>
                    {problem && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{problem}</p>}
                    <button type="button" disabled={busy || !to.length} onClick={send}
                        className="w-full h-12 rounded-full bg-[#E1567A] text-white text-[15px] font-semibold disabled:bg-stone-300 flex items-center justify-center gap-2">
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Envoyer
                    </button>
                    <p className="t-meta text-center">{data.sendFrom ? `Depuis ${data.sendFrom}` : 'Aperçu de test : rien ne part'}</p>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------------------------------------------------------------- her details on the documents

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
                    <p className="t-meta text-left">Une seule fois : reprises sur chaque demande de remboursement. Le guide de réchauffage a sa page (Cuisine → Guide de réchauffage).</p>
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
