'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CalendarCheck, Check, ChevronDown, ChevronRight, Clock, Euro, Flame, ListChecks, Send, Wallet } from 'lucide-react';

type Icon = 'receipt' | 'send' | 'choice' | 'menu' | 'flame' | 'euro' | 'calendar';
interface Item { id: string; urgency: number; icon: Icon; title: string; detail: string; href: string; action: string }

const ICONS: Record<Icon, { el: React.ElementType; tint: string }> = {
    receipt: { el: Wallet, tint: 'bg-rose-50 text-[#E1567A]' },
    send: { el: Send, tint: 'bg-rose-50 text-[#E1567A]' },
    choice: { el: ListChecks, tint: 'bg-amber-50 text-amber-700' },
    menu: { el: BookOpen, tint: 'bg-sky-50 text-sky-700' },
    flame: { el: Flame, tint: 'bg-amber-50 text-amber-700' },
    euro: { el: Euro, tint: 'bg-emerald-50 text-emerald-700' },
    calendar: { el: CalendarCheck, tint: 'bg-amber-50 text-amber-700' }
};
const SHOWN = 4;
const KEY = 'todo-later';
const OPEN_KEY = 'todo-open'; // folded or not, remembered on this device
const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

/**
 * « À faire »: at most four things, the most urgent first, worked out by the app (after a session,
 * the receipts and the refund; a client who hasn't chosen; the menu to open…). Each disappears once
 * done. « Plus tard » hides one until tomorrow.
 */
export default function TodoCard() {
    const [items, setItems] = useState<Item[] | null>(null);
    const [later, setLater] = useState<Record<string, string>>({});
    const [all, setAll] = useState(false);
    const [open, setOpen] = useState(true);

    useEffect(() => {
        try {
            setLater(JSON.parse(localStorage.getItem(KEY) || '{}'));
            setOpen(localStorage.getItem(OPEN_KEY) !== '0');
        } catch { /* private mode */ }
        fetch('/api/admin/todo', { cache: 'no-store' }).then(r => r.json()).then(d => setItems(d.items || [])).catch(() => setItems([]));
    }, []);

    const snooze = (id: string) => {
        const next = Object.fromEntries(Object.entries({ ...later, [id]: todayKey() }).filter(([, d]) => d === todayKey()));
        setLater(next);
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
    };

    const toggle = () => setOpen(o => {
        try { localStorage.setItem(OPEN_KEY, o ? '0' : '1'); } catch { /* private mode */ }
        return !o;
    });

    const visible = (items || []).filter(i => later[i.id] !== todayKey());
    const shown = all ? visible : visible.slice(0, SHOWN);

    return (
        <section className="space-y-3">
            {/* The title folds and unfolds the list */}
            <button type="button" onClick={toggle} aria-expanded={open} className="w-full px-1 flex items-center gap-2 group">
                <span className="t-label">À faire</span>
                {visible.length > 0 && <span className="rounded-full bg-[#E1567A] text-white text-[11px] font-bold px-1.5 min-w-5 h-5 inline-flex items-center justify-center">{visible.length}</span>}
                <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-stone-400 group-hover:text-stone-700">
                    {open ? 'Replier' : 'Afficher'} <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                </span>
            </button>
            {!open ? (
                // Folded: one quiet line, with the most urgent thing so nothing important is hidden
                items && visible.length > 0 ? (
                    <button type="button" onClick={toggle} className="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 flex items-center gap-3 text-left hover:border-stone-300">
                        <span className="w-2 h-2 rounded-full bg-[#E1567A] shrink-0" />
                        <span className="flex-1 min-w-0 text-sm text-stone-700 truncate"><strong className="text-stone-900">{visible[0].title}</strong>{visible.length > 1 ? ` · et ${visible.length - 1} autre${visible.length > 2 ? 's' : ''}` : ''}</span>
                        <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" />
                    </button>
                ) : null
            ) : items === null ? (
                <div className="rounded-3xl border border-stone-200 bg-white p-5 space-y-3">
                    {[0, 1].map(i => <div key={i} className="h-12 rounded-2xl bg-stone-100 animate-pulse" />)}
                </div>
            ) : visible.length === 0 ? (
                <div className="rounded-3xl border border-stone-200 bg-white p-5 flex items-center gap-4">
                    <span className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Check className="w-5 h-5" /></span>
                    <div>
                        <p className="font-serif font-semibold text-lg text-stone-900">Tout est à jour</p>
                        <p className="t-meta">Rien d’urgent pour l’instant. Bonne journée !</p>
                    </div>
                </div>
            ) : (
                <div className="rounded-3xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                    {shown.map((item, i) => {
                        const { el: Ico, tint } = ICONS[item.icon];
                        return (
                            <div key={item.id} className={`flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 ${i === 0 && item.urgency >= 85 ? 'bg-rose-50/40' : ''}`}>
                                <span className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center shrink-0 ${tint}`}><Ico className="w-5 h-5" strokeWidth={1.8} /></span>
                                <Link href={item.href} className="flex-1 min-w-0 group">
                                    <span className="block text-[15px] font-semibold text-stone-900 leading-snug group-hover:text-[#c94567]">{item.title}</span>
                                    <span className="block t-meta">{item.detail}</span>
                                </Link>
                                {/* Computer: « Plus tard » and the action · Phone: the whole row opens it */}
                                <div className="hidden sm:flex items-center gap-1 shrink-0">
                                    <button type="button" onClick={() => snooze(item.id)} title="Plus tard (demain)" aria-label="Plus tard"
                                        className="w-9 h-9 rounded-full flex items-center justify-center text-stone-300 hover:text-stone-600 hover:bg-stone-100"><Clock className="w-4 h-4" /></button>
                                    <Link href={item.href} className="h-9 px-4 rounded-full bg-stone-900 text-white text-xs font-semibold flex items-center hover:bg-stone-800">{item.action}</Link>
                                </div>
                                <Link href={item.href} aria-label={item.action} className="sm:hidden w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-stone-400 shrink-0"><ChevronRight className="w-5 h-5" /></Link>
                            </div>
                        );
                    })}
                    {visible.length > SHOWN && (
                        <button type="button" onClick={() => setAll(a => !a)} className="w-full px-5 py-3 text-xs font-semibold text-stone-500 hover:text-stone-800 hover:bg-stone-50 flex items-center justify-center gap-1">
                            {all ? 'Moins' : `${visible.length - SHOWN} autre${visible.length - SHOWN > 1 ? 's' : ''}`} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${all ? 'rotate-180' : ''}`} />
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
