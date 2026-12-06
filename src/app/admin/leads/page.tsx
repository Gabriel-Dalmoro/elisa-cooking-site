'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, Check, ChevronRight, Clock, Copy, Mail, MapPin, MessageCircle, Phone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useConfirm } from '@/components/admin/useConfirm';

type Slot = 'Matin' | 'Après-midi';
type Status = 'new' | 'slot_held' | 'confirmed' | 'expired' | 'lost';
interface Lead {
    id: string; token: string; status: Status; name: string; email: string; phone: string; address: string;
    distanceKm: number | null; dishCount: number | null; personCount: number | null; frequencyLabel: string;
    priceClient: string; priceBilled: string; avanceImmediate: boolean | null; promo: string; message: string;
    clientId: string | null; notes: string; isTest: boolean; createdAt: string;
}
interface Hold { id: string; date: string; timeSlot: Slot; everyWeeks: 1 | 2 | 4 | null; avanceImmediate: boolean; status: 'held' | 'confirmed' | 'released'; expiresAt: string; paidAt: string | null; createdAt: string }
interface Distance { km: number | null; maxKm: number | null; tooFar: boolean }
interface Item { lead: Lead; hold: Hold | null; freeChefIds: string[]; distances?: Record<string, Distance> }
interface Member { userId: string; displayName: string; role: 'owner' | 'chef' }

const STATUS: Record<Status, { label: string; tone: string }> = {
    slot_held: { label: 'À confirmer', tone: 'bg-rose-50 text-[#c94567] border-rose-200' },
    new: { label: 'Nouveau', tone: 'bg-sky-50 text-sky-800 border-sky-200' },
    confirmed: { label: 'Confirmé', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    expired: { label: 'Expiré', tone: 'bg-stone-100 text-stone-600 border-stone-200' },
    lost: { label: 'Perdu', tone: 'bg-stone-100 text-stone-500 border-stone-200' }
};
const SECTIONS: { title: string; statuses: Status[] }[] = [
    { title: 'Demandes à confirmer (sous 24 h)', statuses: ['slot_held'] },
    { title: 'Nouveaux', statuses: ['new'] },
    { title: 'Confirmés', statuses: ['confirmed'] },
    { title: 'Expirés et perdus', statuses: ['expired', 'lost'] }
];
const EVERY: Record<number, string> = { 1: 'chaque semaine', 2: 'toutes les 2 semaines', 4: 'toutes les 4 semaines' };
const dayLabel = (iso: string) => {
    const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
};
const received = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso));
/** Hours since the client sent the request (promised an answer within 24 h). */
const hoursSince = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600000));
const km = (d: number | null) => (d == null ? '' : `${d.toFixed(1).replace('.', ',')} km`);

/**
 * Leads (Elisa only): every price simulation, its booked slot and where it stands.
 * Nouveau → À confirmer (a request: Elisa accepts or refuses within 24 h) → Confirmé (client + séance(s)
 * planned, n8n sends the invoice) · Expiré / Perdu. Never automatic.
 */
export default function LeadsPage() {
    const [items, setItems] = useState<Item[] | null>(null);
    const [team, setTeam] = useState<Member[]>([]);
    const [testMode, setTestMode] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const { showToast, toastElement } = useToast();
    const { confirm, confirmDialog } = useConfirm();

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/leads', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Chargement impossible');
            setItems(data.items);
            setTeam(data.team);
            setTestMode(!!data.testMode);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        const id = new URLSearchParams(window.location.search).get('lead');
        if (id) setOpenId(id);
    }, []);

    const act = async (lead: Lead, body: object, done: string) => {
        setBusy(true);
        try {
            const res = await fetch(`/api/admin/leads/${lead.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Action impossible');
            showToast(done, 'check');
            await load();
            return true;
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Action impossible', 'error');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const clearTests = async () => {
        if (!(await confirm({ title: 'Supprimer les données de test ?', description: 'Les demandes de test, leurs créneaux, et les clients « TEST · » créés en les confirmant (avec leurs séances) sont supprimés. Les vraies données ne sont pas touchées.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
        setBusy(true);
        try {
            const res = await fetch('/api/admin/leads?test=1', { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Suppression impossible');
            showToast(`${data.leads} demande(s) et ${data.clients} client(s) de test supprimés`, 'check');
            await load();
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Suppression impossible', 'error');
        } finally {
            setBusy(false);
        }
    };

    const nameOf = (id: string) => team.find(t => t.userId === id)?.displayName || 'Chef';
    const open = items?.find(i => i.lead.id === openId) || null;
    const counts = useMemo(() => Object.fromEntries(SECTIONS.map(s => [s.title, (items || []).filter(i => s.statuses.includes(i.lead.status)).length])), [items]);

    return (
        <div className="min-h-screen bg-[#FAFAF9] text-stone-800 pb-28">
            <AdminPageHeader title="Demandes" />
            <main className="max-w-5xl mx-auto px-4 space-y-8">
                {error && <div className="bg-red-50 text-red-700 border border-red-200 p-4 rounded-2xl text-sm">{error}</div>}
                {testMode && (
                    <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950 flex flex-col sm:flex-row sm:items-center gap-3">
                        <p className="flex-1">
                            <strong>Aperçu de test.</strong> Rien n’est envoyé à n8n, à Google Calendar ni par e-mail. Les simulations faites ici créent des demandes <strong>TEST</strong>; les vraies demandes sont en lecture seule.
                        </p>
                        <Button size="sm" variant="outline" disabled={busy} onClick={clearTests} className="rounded-full h-9 bg-white border-violet-300 text-violet-900 shrink-0">Supprimer les données de test</Button>
                    </div>
                )}
                {!items && !error && <div className="bg-white rounded-3xl p-10 text-center text-stone-500 border border-stone-200">Chargement…</div>}
                {items && items.length === 0 && (
                    <div className="bg-white rounded-3xl p-10 text-center text-stone-500 border border-stone-200">
                        Aucune demande pour l’instant. Chaque simulation de prix envoyée depuis le site apparaîtra ici.
                    </div>
                )}

                {items && items.length > 0 && SECTIONS.map(section => {
                    const list = items.filter(i => section.statuses.includes(i.lead.status));
                    if (list.length === 0) return null;
                    return (
                        <section key={section.title} className="space-y-3">
                            <h2 className="t-label px-1">{section.title} · {counts[section.title]}</h2>
                            <div className="rounded-3xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                                {list.map(({ lead, hold }) => (
                                    <button key={lead.id} type="button" onClick={() => setOpenId(lead.id)} className="w-full text-left px-5 py-4 hover:bg-stone-50 transition-colors flex items-center gap-4">
                                        <span className="min-w-0 flex-1 space-y-1">
                                            <span className="flex flex-wrap items-center gap-2">
                                                <span className="t-card-title">{lead.name}</span>
                                                <span className={`text-[11px] font-semibold rounded-full border px-2 py-0.5 ${STATUS[lead.status].tone}`}>{STATUS[lead.status].label}</span>
                                                {lead.isTest && <span className="text-[11px] font-bold rounded-full border px-2 py-0.5 bg-violet-100 text-violet-800 border-violet-300">TEST</span>}
                                                {lead.avanceImmediate && <span className="text-[11px] font-semibold rounded-full border px-2 py-0.5 bg-amber-50 text-amber-800 border-amber-200">Avance immédiate</span>}
                                            </span>
                                            <span className="block t-meta">
                                                {[lead.dishCount && `${lead.dishCount} recettes`, lead.personCount && `${lead.personCount} pers.`, lead.frequencyLabel, lead.priceClient, km(lead.distanceKm)].filter(Boolean).join(' · ')}
                                            </span>
                                            {hold && hold.status !== 'released' && (
                                                <span className="flex items-center gap-1.5 text-sm text-stone-800">
                                                    <CalendarCheck className="w-4 h-4 text-[#E1567A]" />
                                                    {dayLabel(hold.date)}, {hold.timeSlot.toLowerCase()}{hold.everyWeeks ? `, ${EVERY[hold.everyWeeks]}` : ''}
                                                    {hold.status === 'held' && <span className={`t-meta ${hoursSince(hold.createdAt) >= 20 ? '!text-red-600 font-semibold' : ''}`}>· reçue il y a {hoursSince(hold.createdAt)} h</span>}
                                                </span>
                                            )}
                                        </span>
                                        <span className="t-meta shrink-0 hidden sm:block">{received(lead.createdAt)}</span>
                                        <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
                                    </button>
                                ))}
                            </div>
                        </section>
                    );
                })}
            </main>

            <Dialog open={!!open} onOpenChange={o => { if (!o) setOpenId(null); }}>
                <DialogContent className="sm:max-w-lg bg-white rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
                    {open && <LeadDetail item={open} readOnly={testMode && !open.lead.isTest} busy={busy} nameOf={nameOf} act={act} confirm={confirm} onCopied={m => showToast(m, 'check')} />}
                </DialogContent>
            </Dialog>
            {confirmDialog}
            {toastElement}
        </div>
    );
}

function LeadDetail({ item, readOnly, busy, nameOf, act, confirm, onCopied }: {
    item: Item;
    readOnly: boolean;
    busy: boolean;
    nameOf: (id: string) => string;
    act: (lead: Lead, body: object, done: string) => Promise<boolean>;
    confirm: ReturnType<typeof useConfirm>['confirm'];
    onCopied: (message: string) => void;
}) {
    const { lead, hold, freeChefIds } = item;
    const distances = item.distances || {};
    // The nearest chef who goes that far first
    const ranked = [...freeChefIds].sort((a, b) => Number(!!distances[a]?.tooFar) - Number(!!distances[b]?.tooFar) || (distances[a]?.km ?? 999) - (distances[b]?.km ?? 999));
    const [chef, setChef] = useState(ranked[0] || '');
    const [notes, setNotes] = useState(lead.notes);
    useEffect(() => { setChef(ranked[0] || ''); }, [freeChefIds]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setNotes(lead.notes); }, [lead.notes]);

    const link = typeof window !== 'undefined' ? `${window.location.origin}/reserver/${lead.token}` : '';
    const message = `Bonjour ${lead.name.split(/\s+/)[0]} ! Voici le lien pour choisir votre créneau de batch cooking : ${link}`;
    const copy = async (text: string, what: string) => {
        try { await navigator.clipboard.writeText(text); onCopied(`${what} copié`); } catch { onCopied('Copie impossible'); }
    };
    const held = hold?.status === 'held' ? hold : null;

    return (
        <>
            <DialogHeader>
                <DialogTitle className="font-serif font-semibold text-2xl leading-tight text-stone-900 text-left">{lead.name}</DialogTitle>
                <p className="text-sm text-stone-500 text-left">Reçu le {received(lead.createdAt)} · {STATUS[lead.status].label}</p>
            </DialogHeader>

            <div className="space-y-5 pt-2 text-sm">
                {readOnly && <p className="rounded-xl bg-violet-50 border border-violet-200 text-violet-900 p-3">Vraie demande : lecture seule sur l’aperçu de test.</p>}
                <div className="rounded-2xl border border-stone-200 p-3 space-y-2">
                    {lead.phone && <a href={`tel:${lead.phone.replace(/[^0-9+]/g, '')}`} className="flex items-center gap-2 text-stone-900"><Phone className="w-4 h-4 text-stone-400" />{lead.phone}</a>}
                    {lead.email && <a href={`mailto:${lead.email}`} className="flex items-center gap-2 text-stone-800"><Mail className="w-4 h-4 text-stone-400" />{lead.email}</a>}
                    {lead.address && <p className="flex items-center gap-2 text-stone-800"><MapPin className="w-4 h-4 text-stone-400 shrink-0" />{lead.address}{lead.distanceKm != null && <span className="t-meta">· {km(lead.distanceKm)}</span>}</p>}
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {[
                        ['Formule', [lead.dishCount && `${lead.dishCount} recettes`, lead.personCount && `${lead.personCount} pers.`].filter(Boolean).join(' · ')],
                        ['Rythme', lead.frequencyLabel],
                        ['Prix client', lead.priceClient],
                        ['Total facturé', lead.priceBilled],
                        ['Avance immédiate', lead.avanceImmediate == null ? '' : lead.avanceImmediate ? 'Oui' : 'Non'],
                        ['Promo', lead.promo === 'Aucune' ? '' : lead.promo]
                    ].filter(([, v]) => v).map(([k, v]) => (
                        <div key={k}><dt className="t-label">{k}</dt><dd className="text-stone-900">{v}</dd></div>
                    ))}
                </dl>
                {lead.message && <p className="bg-stone-50 border border-stone-200 rounded-2xl p-3 text-stone-700">« {lead.message} »</p>}

                {held && !readOnly && (
                    <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/40 p-4 space-y-3">
                        <p className="font-semibold text-stone-900 flex items-center gap-2">
                            <CalendarCheck className="w-4 h-4 text-[#E1567A]" />
                            {dayLabel(held.date)}, {held.timeSlot.toLowerCase()}{held.everyWeeks ? `, ${EVERY[held.everyWeeks]}` : ''}
                        </p>
                        <p className="t-meta flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Demande reçue il y a {hoursSince(held.createdAt)} h · réponse promise sous 24 h{held.avanceImmediate ? ' · avance immédiate' : ''}</p>
                        {ranked.length > 0 ? (
                            <div className="space-y-2">
                                <span className="t-label block">Qui cuisine ?</span>
                                <div className="space-y-1.5">
                                    {ranked.map(id => {
                                        const d = distances[id];
                                        return (
                                            <label key={id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer ${chef === id ? 'border-[#E1567A] bg-white' : 'border-stone-200 bg-white/60'}`}>
                                                <input type="radio" name="chef" checked={chef === id} onChange={() => setChef(id)} className="w-4 h-4 accent-[#E1567A]" />
                                                <span className="flex-1 font-semibold text-stone-900">{nameOf(id)}</span>
                                                {d?.km != null && <span className={`text-xs ${d.tooFar ? 'text-amber-700 font-semibold' : 'text-stone-500'}`}>{km(d.km)}{d.tooFar ? ` · plus loin que sa zone (${km(d.maxKm)})` : d.maxKm != null ? ' ✓' : ''}</span>}
                                            </label>
                                        );
                                    })}
                                </div>
                                <div className="flex flex-wrap gap-2 pt-1">
                                    <Button disabled={busy || !chef} onClick={async () => {
                                        if (distances[chef]?.tooFar && !(await confirm({ title: `${nameOf(chef)} va plus loin que sa zone`, description: `${km(distances[chef].km)} pour une zone de ${km(distances[chef].maxKm)}. Accepter quand même ?`, confirmLabel: 'Accepter' }))) return;
                                        act(lead, { action: 'confirm', holdId: held.id, chefId: chef, paid: false }, 'Accepté : le client est prévenu, séance ajoutée au planning');
                                    }} className="h-10 rounded-full px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                                        <Check className="w-4 h-4 mr-1" /> Accepter
                                    </Button>
                                    <Button variant="outline" disabled={busy} onClick={async () => {
                                        if (await confirm({ title: 'Refuser cette demande ?', description: 'Le client reçoit un e-mail gentil avec un lien pour choisir une autre date. Le créneau redevient libre.', confirmLabel: 'Refuser', tone: 'danger' })) {
                                            act(lead, { action: 'refuse', holdId: held.id }, 'Refusé : le client peut choisir une autre date');
                                        }
                                    }} className="h-10 rounded-full px-5 font-semibold">
                                        <X className="w-4 h-4 mr-1" /> Refuser
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">Plus personne n’est libre à ce créneau. Refusez : le client reçoit un lien pour choisir une autre date.</p>
                                <Button variant="outline" disabled={busy} onClick={() => act(lead, { action: 'refuse', holdId: held.id }, 'Refusé : le client peut choisir une autre date')} className="h-10 rounded-full px-5 font-semibold">
                                    <X className="w-4 h-4 mr-1" /> Refuser
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                {lead.status === 'confirmed' && lead.clientId && (
                    <Link href="/admin/clients" className="flex items-center gap-2 text-emerald-700 font-semibold"><Check className="w-4 h-4" /> Client créé · voir les clients</Link>
                )}

                {lead.status !== 'confirmed' && (
                    <div className="space-y-2">
                        <span className="t-label block">Lien de réservation</span>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => copy(link, 'Lien')} className="rounded-full h-9 gap-1.5"><Copy className="w-3.5 h-3.5" /> Copier le lien</Button>
                            {lead.phone && (
                                <a href={`https://wa.me/${lead.phone.replace(/\D/g, '').replace(/^0/, '33')}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                                    <Button size="sm" variant="outline" className="rounded-full h-9 gap-1.5 text-emerald-700 border-emerald-300"><MessageCircle className="w-3.5 h-3.5" /> WhatsApp</Button>
                                </a>
                            )}
                        </div>
                    </div>
                )}

                <label className="block space-y-1">
                    <span className="t-label block">Notes</span>
                    <textarea value={notes} rows={2} disabled={readOnly} maxLength={2000} onChange={e => setNotes(e.target.value)} onBlur={() => { if (notes !== lead.notes) act(lead, { action: 'notes', notes }, 'Note enregistrée'); }}
                        className="w-full p-3 rounded-xl border border-stone-300 bg-white text-sm resize-none" placeholder="Rappelée le…, attend la réponse de son conjoint…" />
                </label>

                {!readOnly && <div className="pt-2 border-t border-stone-100">
                    {lead.status === 'lost' || lead.status === 'expired' ? (
                        <button type="button" disabled={busy} onClick={() => act(lead, { action: 'reopen' }, 'Demande remise en « Nouveau »')} className="text-xs text-stone-600 underline">Remettre en « Nouveau »</button>
                    ) : lead.status !== 'confirmed' && (
                        <button type="button" disabled={busy} onClick={() => act(lead, { action: 'lost' }, 'Demande marquée perdue')} className="text-xs text-stone-500 underline">Marquer comme perdu</button>
                    )}
                </div>}
            </div>
        </>
    );
}
