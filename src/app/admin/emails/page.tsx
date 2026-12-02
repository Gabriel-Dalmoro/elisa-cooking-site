'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Check, Clock, Loader2, Mail, Paperclip, RotateCw, Send, Unplug } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';

type Status = 'queued' | 'sending' | 'sent' | 'failed' | 'test';
interface Message {
    id: string; kind: string; toEmail: string; toName: string | null; subject: string; status: Status; attempts: number;
    lastError: string | null; nextAttemptAt: string | null; fromEmail: string | null; attachmentNames: string[]; isTest: boolean;
    createdAt: string; sentAt: string | null;
}
interface Data {
    account: { email: string; connectedAt: string; lastError: string | null; demo: boolean } | null;
    messages: Message[];
    testMode: boolean;
    setup: { oauth: boolean; key: boolean; demo: boolean };
}

const KIND_LABEL: Record<string, string> = { grocery_refund: 'Remboursement courses', test: 'Test', demo_fail: 'Essai d’échec' };
const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));

const CONNECT_RESULT: Record<string, { text: string; ok?: boolean }> = {
    connected: { text: 'Gmail est connecté. Les e-mails partent maintenant depuis votre adresse.', ok: true },
    paused: { text: 'L’envoi des e-mails depuis l’app arrive très bientôt.' },
    cancelled: { text: 'Connexion annulée sur l’écran Google.' },
    expired: { text: 'La connexion a pris trop de temps. Recommencez.' },
    denied: { text: 'Seule Elisa peut connecter le Gmail.' },
    not_configured: { text: 'La connexion Google n’est pas encore installée (GOOGLE_OAUTH_CLIENT_ID / SECRET).' },
    no_key: { text: 'Il manque la clé de chiffrement (MAIL_TOKEN_KEY) dans Vercel.' }
};

function StatusChip({ m }: { m: Message }) {
    if (m.status === 'sent') return <span className="chip bg-emerald-50 text-emerald-700 border-emerald-200"><Check className="w-3 h-3" /> Envoyé</span>;
    if (m.status === 'test') return <span className="chip bg-violet-50 text-violet-700 border-violet-200">Test · non envoyé</span>;
    if (m.status === 'failed') return <span className="chip bg-red-50 text-red-700 border-red-200"><AlertTriangle className="w-3 h-3" /> Échec</span>;
    return <span className="chip bg-amber-50 text-amber-800 border-amber-200"><Clock className="w-3 h-3" /> En cours</span>;
}

/**
 * E-mails (Elisa only): the Gmail the app sends from, and every e-mail the app sent, with its
 * status. A failed e-mail is tried again by itself; « Réessayer » sends it now.
 */
function EmailsPage() {
    const params = useSearchParams();
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const { showToast, toastElement } = useToast();
    const { confirm, confirmDialog } = useConfirm();

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/mail', { cache: 'no-store' });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || 'Chargement impossible');
            setData(d);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const result = params.get('gmail');
    // (the demo connection already has its own banner below)
    const resultInfo = result && result !== 'connected_demo' ? (CONNECT_RESULT[result] || { text: `Connexion impossible : ${params.get('reason') || result}` }) : null;

    const act = async (key: string, init: RequestInit, ok: (d: { message?: Message }) => string) => {
        setBusy(key);
        try {
            const res = await fetch('/api/admin/mail', { ...init, headers: { 'Content-Type': 'application/json' } });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || 'Impossible');
            if (d.message?.status === 'failed') showToast(d.message.lastError || 'Envoi impossible', 'error');
            else showToast(ok(d), 'check');
            await load();
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Impossible', 'error');
        } finally {
            setBusy(null);
        }
    };

    const disconnect = async () => {
        if (!(await confirm({ title: 'Déconnecter Gmail ?', description: 'L’app ne pourra plus envoyer d’e-mails tant que vous ne l’aurez pas reconnecté. Votre boîte Gmail n’est pas touchée.', confirmLabel: 'Déconnecter', tone: 'danger' }))) return;
        act('disconnect', { method: 'DELETE' }, () => 'Gmail déconnecté');
    };

    const account = data?.account;
    const ready = data ? (data.setup.oauth && data.setup.key) || data.setup.demo : false;

    return (
        <div className="min-h-screen bg-[#FAFAF9] pb-10">
            <style>{'.chip{display:inline-flex;align-items:center;gap:.25rem;border-width:1px;border-radius:999px;padding:.1rem .5rem;font-size:11px;font-weight:600;white-space:nowrap}'}</style>
            <AdminPageHeader title="E-mails" />
            <div className="max-w-3xl mx-auto px-4 space-y-8">
                {resultInfo && (
                    <div className={`rounded-2xl p-3 text-sm border ${resultInfo.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>{resultInfo.text}</div>
                )}
                {error && <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">{error}</div>}
                {!data && !error && <div className="flex justify-center py-16 text-stone-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}

                {data && (
                    <>
                        {data.testMode && (
                            <div className="bg-violet-50 border border-violet-200 text-violet-900 rounded-2xl p-3 text-sm">
                                {data.setup.demo
                                    ? 'Aperçu en mode démo : la connexion Gmail est simulée (pas besoin de Google Cloud). Tout s’essaie ici, aucun e-mail ne part.'
                                    : 'Aperçu de test : les e-mails sont enregistrés ici mais ne partent pas. Seul l’e-mail de test (vers vous-même) part vraiment.'}
                            </div>
                        )}

                        {/* The Gmail the app sends from */}
                        <section className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4">
                            <div className="flex items-start gap-4">
                                <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${account && !account.lastError ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-[#E1567A]'}`}>
                                    <Mail className="w-5 h-5" />
                                </span>
                                <div className="flex-1 min-w-0 space-y-1">
                                    <p className="t-card-title flex items-center gap-2">
                                        {account ? 'Gmail connecté' : 'Connecter votre Gmail'}
                                        {account?.demo && <span className="rounded-full bg-violet-100 text-violet-700 px-2 py-px text-[11px] font-bold">DÉMO</span>}
                                    </p>
                                    {account ? (
                                        <p className="text-sm text-stone-600">Les e-mails partent depuis <strong>{account.email}</strong>, et apparaissent dans vos « Messages envoyés ».</p>
                                    ) : (
                                        <p className="text-sm text-stone-600">Une seule fois : l’app enverra vos e-mails (remboursements, …) depuis votre adresse, comme si vous les écriviez. Elle ne peut que <strong>envoyer</strong>, jamais lire vos e-mails.</p>
                                    )}
                                    {account?.lastError && <p className="text-sm text-red-700 flex items-start gap-1.5"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{account.lastError}</p>}
                                </div>
                            </div>
                            {!ready && (
                                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                                    Installation à finir avant de connecter : {[!data.setup.oauth && 'la connexion Google (GOOGLE_OAUTH_CLIENT_ID / SECRET)', !data.setup.key && 'la clé MAIL_TOKEN_KEY'].filter(Boolean).join(' et ')}.
                                </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                                {(!account || account.lastError) && (
                                    <a href={ready ? `/api/admin/mail/connect${account ? `?hint=${encodeURIComponent(account.email)}` : ''}` : undefined} aria-disabled={!ready}
                                        className={`h-11 px-5 rounded-full text-sm font-semibold flex items-center gap-2 ${ready ? 'bg-[#E1567A] text-white hover:bg-[#c94567]' : 'bg-stone-200 text-stone-400 pointer-events-none'}`}>
                                        <Mail className="w-4 h-4" /> {account ? 'Reconnecter Gmail' : 'Connecter Gmail'}
                                    </a>
                                )}
                                {account && (
                                    <>
                                        <button type="button" disabled={busy !== null} onClick={() => act('test', { method: 'POST', body: JSON.stringify({ action: 'test' }) }, () => `E-mail de test envoyé à ${account.email}`)}
                                            className="h-11 px-5 rounded-full text-sm font-semibold flex items-center gap-2 bg-white border border-stone-200 text-stone-800 hover:border-stone-300">
                                            {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} M’envoyer un test
                                        </button>
                                        {data.testMode && (
                                            <button type="button" disabled={busy !== null} onClick={() => act('fail', { method: 'POST', body: JSON.stringify({ action: 'demo_fail' }) }, () => 'Essai créé')}
                                                className="h-11 px-5 rounded-full text-sm font-semibold flex items-center gap-2 bg-white border border-dashed border-violet-300 text-violet-700 hover:bg-violet-50">
                                                {busy === 'fail' ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />} Simuler un échec
                                            </button>
                                        )}
                                        <button type="button" disabled={busy !== null} onClick={disconnect}
                                            className="h-11 px-4 rounded-full text-sm font-semibold flex items-center gap-2 text-stone-500 hover:text-red-600">
                                            <Unplug className="w-4 h-4" /> Déconnecter
                                        </button>
                                    </>
                                )}
                            </div>
                        </section>

                        {/* Everything the app sent */}
                        <section className="space-y-2">
                            <h2 className="t-label px-1">E-mails envoyés par l’app</h2>
                            {data.messages.length === 0 ? (
                                <p className="text-sm text-stone-500 px-1">Aucun pour l’instant.</p>
                            ) : (
                                <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                                    {data.messages.map(m => (
                                        <div key={m.id} className="px-4 py-3.5 space-y-1.5">
                                            <div className="flex items-start gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-[15px] font-semibold text-stone-900 truncate">{m.subject}</p>
                                                    <p className="t-meta truncate">
                                                        À {m.toName ? `${m.toName} · ` : ''}{m.toEmail} · {KIND_LABEL[m.kind] || m.kind} · {when(m.sentAt || m.createdAt)}
                                                    </p>
                                                </div>
                                                <StatusChip m={m} />
                                            </div>
                                            {m.attachmentNames.length > 0 && (
                                                <p className="t-meta flex items-center gap-1"><Paperclip className="w-3 h-3" />{m.attachmentNames.join(', ')}</p>
                                            )}
                                            {m.status === 'failed' && (
                                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                                    <span className="text-red-700 flex-1 min-w-0">
                                                        {m.lastError}
                                                        {m.nextAttemptAt && <span className="text-stone-500"> · nouvel essai vers {when(m.nextAttemptAt)}</span>}
                                                    </span>
                                                    <button type="button" disabled={busy !== null} onClick={() => act(m.id, { method: 'POST', body: JSON.stringify({ action: 'retry', id: m.id }) }, () => 'E-mail envoyé')}
                                                        className="h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 bg-stone-900 text-white">
                                                        {busy === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />} Réessayer
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
            {toastElement}
            {confirmDialog}
        </div>
    );
}

export default function Page() {
    return <Suspense fallback={null}><EmailsPage /></Suspense>;
}
