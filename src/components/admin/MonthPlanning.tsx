'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, Clock, Repeat, Sun, Moon, ArrowRight, RefreshCw } from 'lucide-react';
import { chefColor, chefName, useStaff } from '@/components/admin/StaffContext';
import { currentMonthKey, getMonthGrid, getParisDateTimeInfo, getWeekOffsetForDate, shiftMonthKey } from '@/lib/dateUtils';
import { formatTimeFr } from '@/lib/types/cooking-ops';
import type { MonthSession } from '@/lib/cookingOps';

const DAY_HEADERS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const MAX_CHIPS = 3; // per day on a computer; the rest shows as « +2 »

interface Props {
    /** 'all' | 'elisa' | chef id — Elisa's filter (a chef only ever gets their own sessions) */
    chefFilter: string;
    /** Re-read Elisa's Google Calendar for these weeks first? */
    syncGoogle: boolean;
    syncedRecently: (weekOffset: number) => boolean;
    rememberSync: (weekOffset: number) => void;
    /** Opens the week view on the week of that Monday */
    onOpenWeek: (weekOffset: number) => void;
}

function readMonthFromUrl(): string | null {
    const m = new URLSearchParams(window.location.search).get('mois');
    return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : null;
}

export default function MonthPlanning({ chefFilter, syncGoogle, syncedRecently, rememberSync, onOpenWeek }: Props) {
    const { isOwner, chefs } = useStaff();
    const activeChefs = chefs.filter(c => c.active);
    const todayIso = getParisDateTimeInfo(new Date()).isoDate;

    const [month, setMonth] = useState<string>(() => (typeof window !== 'undefined' && readMonthFromUrl()) || currentMonthKey());
    const [sessions, setSessions] = useState<MonthSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedDay, setSelectedDay] = useState<string | null>(null);

    const grid = useMemo(() => getMonthGrid(month), [month]);
    const isCurrentMonth = month === currentMonthKey();

    const load = async (force = false) => {
        // Elisa's weeks synced less than 10 min ago aren't asked to Google again
        const offsets = grid.weeks.map(w => getWeekOffsetForDate(w.mondayIso));
        const toSync = syncGoogle ? offsets.filter(o => force || !syncedRecently(o)) : [];
        setLoading(sessions.length === 0);
        setSyncing(toSync.length > 0);
        setError(null);
        try {
            const qs = new URLSearchParams({ month });
            if (toSync.length) qs.set('sync', toSync.join(','));
            const res = await fetch(`/api/cooking-ops/admin/month?${qs}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erreur de chargement');
            setSessions(data.sessions || []);
            if (data.syncError) setError(`Google Agenda n'a pas répondu : les séances affichées sont celles déjà enregistrées.`);
            else toSync.forEach(rememberSync);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erreur de chargement');
        } finally {
            setLoading(false);
            setSyncing(false);
        }
    };

    useEffect(() => {
        setSelectedDay(month === currentMonthKey() ? todayIso : null);
        // Keep the month in the address so a refresh (or a shared link) lands on it
        const url = new URL(window.location.href);
        url.searchParams.set('mois', month);
        window.history.replaceState(null, '', url.toString());
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month, syncGoogle]);

    // Same filter as the week view
    const visible = useMemo(() => {
        if (!isOwner || chefFilter === 'all' || activeChefs.length === 0) return sessions;
        if (chefFilter === 'elisa') return sessions.filter(s => !s.assignedTo);
        return sessions.filter(s => s.assignedTo === chefFilter);
    }, [sessions, chefFilter, isOwner, activeChefs.length]);

    const byDay = useMemo(() => {
        const map = new Map<string, MonthSession[]>();
        for (const s of visible) {
            const list = map.get(s.dateIso) || [];
            list.push(s);
            map.set(s.dateIso, list);
        }
        // Morning first, then by arrival time
        for (const list of map.values()) {
            list.sort((a, b) => (a.timeSlot === b.timeSlot ? (a.arrivalTime || '').localeCompare(b.arrivalTime || '') : a.timeSlot === 'Matin' ? -1 : 1));
        }
        return map;
    }, [visible]);

    const inMonth = visible.filter(s => s.dateIso.slice(0, 7) === month);
    const chosenCount = inMonth.filter(s => s.chosen).length;
    const showChef = isOwner && chefs.length > 0;
    const selectedSessions = selectedDay ? byDay.get(selectedDay) || [] : [];
    const selectedLabel = selectedDay
        ? new Date(`${selectedDay}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
        : '';

    const openWeekOf = (dateIso: string) => onOpenWeek(getWeekOffsetForDate(dateIso));

    return (
        <div className="space-y-4">
            {/* Month stepper */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-stone-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setMonth(m => shiftMonthKey(m, -1))}
                        className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
                        title="Mois précédent"
                        aria-label="Mois précédent"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <h2 className="text-2xl font-serif font-semibold text-stone-900 px-1 first-letter:uppercase min-w-[9.5rem] text-center">
                        {grid.label}
                    </h2>
                    <button
                        onClick={() => setMonth(m => shiftMonthKey(m, 1))}
                        className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
                        title="Mois suivant"
                        aria-label="Mois suivant"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                    {!isCurrentMonth && (
                        <button
                            onClick={() => setMonth(currentMonthKey())}
                            className="text-xs text-[#E1567A] font-bold hover:underline cursor-pointer bg-rose-50 px-3 py-1 rounded-full border border-rose-200 ml-1"
                        >
                            ↩ Ce mois-ci
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-3 text-xs text-stone-600">
                    <span><strong className="text-stone-900">{inMonth.length}</strong> séance{inMonth.length > 1 ? 's' : ''}</span>
                    <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-emerald-600" /><strong className="text-stone-900">{chosenCount}</strong> choix reçu{chosenCount > 1 ? 's' : ''}</span>
                    {syncGoogle && (
                        <button
                            onClick={() => load(true)}
                            disabled={syncing}
                            className="flex items-center gap-1 border border-stone-300 rounded-full px-2.5 py-1 font-semibold bg-white cursor-pointer disabled:opacity-60"
                            title="Relire Google Agenda pour tout le mois"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 text-amber-600 ${syncing ? 'animate-spin' : ''}`} />
                            {syncing ? 'Google…' : 'Sync'}
                        </button>
                    )}
                </div>
            </div>

            {error && (
                <div className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-3 py-2">{error}</div>
            )}

            {/* Who's who (everyone's planning) */}
            {showChef && chefFilter === 'all' && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 px-1">
                    {[{ id: null as string | null, name: 'Elisa' }, ...activeChefs.map(c => ({ id: c.userId as string | null, name: c.displayName }))].map(c => (
                        <span key={c.id ?? 'elisa'} className="flex items-center gap-1.5">
                            <span className={`w-2.5 h-2.5 rounded-full ${chefColor(chefs, c.id).dot}`} />{c.name}
                        </span>
                    ))}
                </div>
            )}

            {/* The calendar: Monday on the left, like every French calendar */}
            <div className={`bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden transition-opacity ${loading ? 'opacity-50' : ''}`}>
                <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50">
                    {DAY_HEADERS.map((d, i) => (
                        <div key={d} className={`py-2 text-center text-[11px] sm:text-xs font-bold uppercase tracking-wider ${i >= 5 ? 'text-stone-400' : 'text-stone-600'}`}>{d}</div>
                    ))}
                </div>
                {grid.weeks.map(week => (
                    <div key={week.mondayIso} className="grid grid-cols-7 border-b border-stone-100 last:border-b-0">
                        {week.days.map(day => {
                            const list = byDay.get(day.isoDate) || [];
                            const isToday = day.isoDate === todayIso;
                            const isSelected = day.isoDate === selectedDay;
                            return (
                                <button
                                    key={day.isoDate}
                                    type="button"
                                    onClick={() => setSelectedDay(day.isoDate)}
                                    aria-label={`${day.dayNumber} — ${list.length} séance(s)`}
                                    className={`text-left min-h-[3.75rem] sm:min-h-[6.5rem] p-1 sm:p-1.5 border-r border-stone-100 last:border-r-0 flex flex-col gap-1 cursor-pointer transition-colors
                                        ${day.isWeekend ? 'bg-stone-50/70' : 'bg-white'}
                                        ${isSelected ? 'ring-2 ring-inset ring-[#E1567A]/60 bg-rose-50/60' : 'hover:bg-rose-50/40'}`}
                                >
                                    <span className={`self-center sm:self-start text-xs sm:text-sm font-semibold w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full tabular-nums
                                        ${isToday ? 'bg-[#E1567A] text-white' : day.inMonth ? 'text-stone-800' : 'text-stone-300'}`}>
                                        {day.dayNumber}
                                    </span>

                                    {/* Phone: one dot per session, in the cook's colour */}
                                    {list.length > 0 && (
                                        <span className="sm:hidden flex flex-wrap justify-center gap-0.5">
                                            {list.slice(0, 4).map(s => (
                                                <span key={s.id} className={`w-1.5 h-1.5 rounded-full ${chefColor(chefs, s.assignedTo).dot} ${day.inMonth ? '' : 'opacity-40'}`} />
                                            ))}
                                            {list.length > 4 && <span className="text-[9px] leading-none text-stone-500 font-bold">+</span>}
                                        </span>
                                    )}

                                    {/* Computer: the sessions themselves */}
                                    <span className={`hidden sm:flex flex-col gap-1 min-w-0 ${day.inMonth ? '' : 'opacity-50'}`}>
                                        {list.slice(0, MAX_CHIPS).map(s => {
                                            const color = chefColor(chefs, s.assignedTo);
                                            return (
                                                <span key={s.id} className={`flex items-center gap-1 min-w-0 rounded-md border px-1 py-0.5 text-[11px] leading-tight ${color.pill}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${color.dot}`} />
                                                    <span className="font-semibold tabular-nums shrink-0">{s.arrivalTime ? formatTimeFr(s.arrivalTime) : s.timeSlot === 'Matin' ? 'Mat.' : 'Ap.-m.'}</span>
                                                    <span className="truncate">{s.clientName}</span>
                                                    {s.chosen && <Check className="w-3 h-3 shrink-0 text-emerald-600 ml-auto" />}
                                                </span>
                                            );
                                        })}
                                        {list.length > MAX_CHIPS && (
                                            <span className="text-[11px] font-bold text-stone-500 px-1">+{list.length - MAX_CHIPS} autre{list.length - MAX_CHIPS > 1 ? 's' : ''}</span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                ))}
            </div>

            {/* The day tapped: its sessions, and a way into that week */}
            {selectedDay && (
                <div className="bg-white rounded-3xl p-4 sm:p-5 border border-stone-200 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-serif font-semibold text-lg text-stone-900 first-letter:uppercase">{selectedLabel}</h3>
                        <button
                            onClick={() => openWeekOf(selectedDay)}
                            className="text-xs font-bold text-white bg-stone-900 hover:bg-stone-700 rounded-full px-3.5 py-2 flex items-center gap-1.5 cursor-pointer"
                        >
                            Voir la semaine <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    {selectedSessions.length === 0 ? (
                        <p className="text-sm text-stone-500">Aucune séance ce jour-là.</p>
                    ) : (
                        <ul className="space-y-2">
                            {selectedSessions.map(s => {
                                const color = chefColor(chefs, s.assignedTo);
                                return (
                                    <li key={s.id}>
                                        <button
                                            onClick={() => openWeekOf(s.dateIso)}
                                            className="w-full text-left flex items-center gap-3 rounded-2xl border border-stone-200 hover:border-[#E1567A]/50 hover:bg-rose-50/40 px-3 py-2.5 cursor-pointer"
                                        >
                                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color.dot}`} />
                                            <span className="flex items-center gap-1 text-xs font-semibold text-stone-700 w-20 shrink-0">
                                                {s.timeSlot === 'Matin' ? <Sun className="w-3.5 h-3.5 text-amber-600" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
                                                {s.arrivalTime ? formatTimeFr(s.arrivalTime) : s.timeSlot}
                                            </span>
                                            <span className="flex-1 min-w-0">
                                                <span className="block font-semibold text-stone-900 truncate">{s.clientName}</span>
                                                <span className="flex flex-wrap items-center gap-1 mt-0.5">
                                                    {showChef && (
                                                        <span className={`text-[11px] font-bold rounded-full border px-2 py-0.5 ${color.pill}`}>{chefName(chefs, s.assignedTo)}</span>
                                                    )}
                                                    {s.recurring && (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold rounded-full border border-rose-200 bg-rose-50 text-[#c94567] px-2 py-0.5"><Repeat className="w-3 h-3" /> Récurrent</span>
                                                    )}
                                                </span>
                                            </span>
                                            {s.chosen ? (
                                                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0"><Check className="w-3 h-3" /> Plats choisis</span>
                                            ) : s.dateIso >= todayIso && (
                                                <span className="text-[11px] font-bold text-stone-500 bg-stone-50 border border-stone-200 rounded-full px-2 py-0.5 flex items-center gap-1 shrink-0"><Clock className="w-3 h-3" /> En attente</span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
