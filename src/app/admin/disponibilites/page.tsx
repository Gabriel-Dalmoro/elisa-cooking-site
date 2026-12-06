'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarOff, Check, Moon, Plus, Sun, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { useToast } from '@/components/admin/useToast';
import { useStaff } from '@/components/admin/StaffContext';
import ZoneCard, { UsualZoneCard, type ChefZone } from '@/components/admin/availability/ZoneCard';

type Slot = 'Matin' | 'Après-midi';
interface Member { userId: string; displayName: string; role: 'owner' | 'chef' }
interface Row { staffId: string; weekday: number; timeSlot: Slot }
interface TimeOff { id: string; staffId: string; date: string; timeSlot: Slot | null; note: string }

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const SLOTS: Slot[] = ['Matin', 'Après-midi'];
const frDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

/**
 * When each person cooks: their usual week (Matin / Après-midi per day) and their time off.
 * The booking page only offers a slot when at least one person is free then. Also each person's
 * travel zone (shown to Elisa when she picks who cooks) and, for Elisa, the business's usual zone.
 */
export default function AvailabilityPage() {
    const { isOwner } = useStaff();
    const [team, setTeam] = useState<Member[]>([]);
    const [rows, setRows] = useState<Row[]>([]);
    const [timeOff, setTimeOff] = useState<TimeOff[]>([]);
    const [zones, setZones] = useState<Record<string, ChefZone> | null>(null);
    const [usualZoneKm, setUsualZoneKm] = useState<number | null>(null);
    const [selected, setSelected] = useState<string>('');
    const [draft, setDraft] = useState<Set<string>>(new Set());
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [off, setOff] = useState({ from: '', to: '', slot: '' as '' | Slot, note: '' });
    const { showToast, toastElement } = useToast();

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/availability', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Chargement impossible');
            const team: Member[] = data.team || [];
            setTeam(team);
            setRows(data.availability || []);
            setTimeOff(data.timeOff || []);
            setZones(data.zones ?? null);
            setUsualZoneKm(data.usualZoneKm ?? null);
            setSelected(prev => prev || team.find(m => m.role === 'owner')?.userId || team[0]?.userId || '');
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Chargement impossible');
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    // The selected person's week, editable before saving
    useEffect(() => {
        setDraft(new Set(rows.filter(r => r.staffId === selected).map(r => `${r.weekday}|${r.timeSlot}`)));
        setDirty(false);
    }, [rows, selected]);

    const toggle = (weekday: number, slot: Slot) => {
        setDraft(prev => {
            const next = new Set(prev);
            const key = `${weekday}|${slot}`;
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
        setDirty(true);
    };

    const call = async (method: string, body?: unknown, query = '') => {
        setBusy(true);
        try {
            const res = await fetch(`/api/admin/availability${query}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Action impossible');
            await load();
            return true;
        } catch (e) {
            showToast(e instanceof Error ? e.message : 'Action impossible', 'error');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const saveWeek = async () => {
        const list = [...draft].map(k => { const [w, s] = k.split('|'); return { weekday: Number(w), timeSlot: s as Slot }; });
        if (await call('PUT', { staffId: selected, rows: list })) showToast('Semaine type enregistrée', 'check');
    };

    const addOff = async () => {
        if (!off.from) return;
        if (await call('POST', { staffId: selected, from: off.from, to: off.to || off.from, timeSlot: off.slot || null, note: off.note })) {
            setOff({ from: '', to: '', slot: '', note: '' });
            showToast('Absence ajoutée', 'check');
        }
    };

    const member = team.find(m => m.userId === selected);
    const myOff = useMemo(() => timeOff.filter(o => o.staffId === selected), [timeOff, selected]);

    return (
        <div className="min-h-screen bg-[#FAFAF9] text-stone-800 pb-28">
            <AdminPageHeader title={isOwner ? 'Disponibilités' : 'Mes disponibilités'} />
            <main className="max-w-4xl mx-auto px-4 space-y-5">
                {error && <div className="bg-red-50 text-red-700 border border-red-200 p-4 rounded-2xl text-sm">{error}</div>}

                {team.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                        {team.map(m => (
                            <button
                                key={m.userId}
                                type="button"
                                onClick={() => setSelected(m.userId)}
                                className={`h-9 px-4 rounded-full border text-sm font-semibold ${selected === m.userId ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-700 border-stone-300'}`}
                            >
                                {m.displayName || (m.role === 'owner' ? 'Elisa' : 'Chef')}
                            </button>
                        ))}
                    </div>
                )}

                {member && (
                    <>
                        <section className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="t-card-title text-xl">Semaine type</h2>
                                <Button size="sm" disabled={busy || !dirty} onClick={saveWeek} className="rounded-full h-9 px-4 text-sm font-semibold bg-[#E1567A] hover:bg-[#c94567] text-white disabled:bg-stone-200 disabled:text-stone-500">
                                    {dirty ? 'Enregistrer' : <><Check className="w-4 h-4 mr-1" /> Enregistrée</>}
                                </Button>
                            </div>
                            <div className="grid grid-cols-[auto_1fr_1fr] gap-x-2 gap-y-1.5 items-center max-w-md">
                                <span />
                                {SLOTS.map(s => (
                                    <span key={s} className="t-label flex items-center justify-center gap-1">
                                        {s === 'Matin' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}{s}
                                    </span>
                                ))}
                                {DAYS.map((day, i) => (
                                    <React.Fragment key={day}>
                                        <span className="text-sm font-medium text-stone-700 pr-3">{day}</span>
                                        {SLOTS.map(s => {
                                            const on = draft.has(`${i + 1}|${s}`);
                                            return (
                                                <button
                                                    key={s}
                                                    type="button"
                                                    aria-pressed={on}
                                                    onClick={() => toggle(i + 1, s)}
                                                    className={`h-10 rounded-xl border text-sm font-semibold transition-colors ${on ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-stone-200 text-stone-400 hover:border-stone-300'}`}
                                                >
                                                    {on ? 'Disponible' : '—'}
                                                </button>
                                            );
                                        })}
                                    </React.Fragment>
                                ))}
                            </div>
                        </section>

                        {zones && (
                            <ZoneCard name={member.displayName || (member.role === 'owner' ? 'Elisa' : 'ce chef')} zone={zones[member.userId] || null} busy={busy}
                                onSave={async zone => { const ok = await call('PATCH', { staffId: selected, zone }); if (ok) showToast('Zone enregistrée', 'check'); return ok; }} />
                        )}
                        {isOwner && usualZoneKm != null && (
                            <UsualZoneCard km={usualZoneKm} busy={busy}
                                onSave={async km => { const ok = await call('PATCH', { usualZoneKm: km }); if (ok) showToast('Zone habituelle enregistrée', 'check'); return ok; }} />
                        )}

                        <section className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 space-y-4">
                            <h2 className="t-card-title text-xl flex items-center gap-2"><CalendarOff className="w-5 h-5 text-stone-400" /> Absences</h2>
                            <div className="flex flex-wrap items-end gap-2">
                                <label className="space-y-1"><span className="t-label block">Du</span>
                                    <input type="date" value={off.from} onChange={e => setOff({ ...off, from: e.target.value })} className="h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm" />
                                </label>
                                <label className="space-y-1"><span className="t-label block">Au (optionnel)</span>
                                    <input type="date" value={off.to} min={off.from} onChange={e => setOff({ ...off, to: e.target.value })} className="h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm" />
                                </label>
                                <label className="space-y-1"><span className="t-label block">Quand</span>
                                    <select value={off.slot} onChange={e => setOff({ ...off, slot: e.target.value as '' | Slot })} className="h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm">
                                        <option value="">Toute la journée</option>
                                        <option value="Matin">Matin</option>
                                        <option value="Après-midi">Après-midi</option>
                                    </select>
                                </label>
                                <label className="space-y-1 flex-1 min-w-[10rem]"><span className="t-label block">Note</span>
                                    <input value={off.note} maxLength={200} onChange={e => setOff({ ...off, note: e.target.value })} placeholder="Ex : vacances, rendez-vous" className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm" />
                                </label>
                                <Button size="sm" disabled={busy || !off.from} onClick={addOff} className="rounded-full h-10 px-4 text-sm font-semibold bg-stone-900 text-white">
                                    <Plus className="w-4 h-4 mr-1" /> Ajouter
                                </Button>
                            </div>
                            {myOff.length === 0 ? (
                                <p className="t-meta">Aucune absence prévue.</p>
                            ) : (
                                <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200">
                                    {myOff.map(o => (
                                        <li key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                                            <span className="font-medium text-stone-900 first-letter:uppercase">{frDate(o.date)}</span>
                                            <span className="t-meta">{o.timeSlot || 'Toute la journée'}{o.note ? ` · ${o.note}` : ''}</span>
                                            <button type="button" disabled={busy} onClick={() => call('DELETE', undefined, `?id=${o.id}`)} className="ml-auto p-1.5 text-stone-300 hover:text-red-600" title="Retirer">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </>
                )}
            </main>
            {toastElement}
        </div>
    );
}
