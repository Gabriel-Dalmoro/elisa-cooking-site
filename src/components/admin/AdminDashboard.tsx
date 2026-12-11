'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Navigation, Pencil, Star } from 'lucide-react';
import { isTucked, navFor, pinnablePages, type NavItem } from '@/lib/adminNav';
import TodoCard from './TodoCard';
import { useShortcuts } from './ShortcutsContext';
import { SoonBadge, usePausedModules } from './FeatureContext';
import { useToast } from './useToast';

// One colour per group, the same everywhere
const GROUP_TINT: Record<string, string> = {
    agenda: 'bg-amber-50 text-amber-700',
    clients: 'bg-sky-50 text-sky-700',
    cuisine: 'bg-rose-50 text-[#E1567A]',
    facturation: 'bg-emerald-50 text-emerald-700',
    promotion: 'bg-violet-50 text-violet-700',
    reglages: 'bg-stone-100 text-stone-600'
};

/**
 * The admin home: the day first, then « Mes raccourcis » (the pages this person uses most, chosen
 * by them, as big cards), then every other page in compact rows grouped like the left menu.
 * Same for Elisa and her chefs: a chef just sees fewer pages.
 */
export default function AdminDashboard({
    displayName, isOwner, refused
}: {
    displayName: string | null;
    isOwner: boolean;
    refused?: boolean;
}) {
    const role = isOwner ? 'owner' : 'chef';
    const firstName = displayName?.split(/\s+/)[0];
    const { shortcuts, save } = useShortcuts();
    const paused = usePausedModules();
    const soon = (item: NavItem) => (paused.includes(item.module) ? <SoonBadge /> : null);
    const [editing, setEditing] = useState(false);
    const [showMore, setShowMore] = useState(false);
    const { showToast, toastElement } = useToast();
    // Today's date, written in the browser (avoids a server/browser mismatch)
    const [today, setToday] = useState('');
    useEffect(() => {
        const text = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).format(new Date());
        setToday(text.charAt(0).toUpperCase() + text.slice(1));
    }, []);

    const groups = navFor(role).filter(g => g.title);
    const groupOf = new Map(groups.flatMap(g => g.items.map(i => [i.href, g.id] as const)));
    const pages = pinnablePages(role);
    const pinned = shortcuts.map(h => pages.find(p => p.href === h)).filter((p): p is NavItem => Boolean(p));
    const tint = (href: string) => GROUP_TINT[groupOf.get(href) || ''] || 'bg-stone-100 text-stone-600';

    const toggle = async (href: string) => {
        const next = shortcuts.includes(href) ? shortcuts.filter(h => h !== href) : [...shortcuts, href];
        const problem = await save(next);
        if (problem) showToast(problem, 'error');
    };

    const bigCard = (item: NavItem) => (
        <Link prefetch={false} key={item.href} href={item.href} className="group rounded-3xl border border-stone-200 bg-white p-6 hover:border-stone-300 hover:shadow-[0_8px_30px_-12px_rgba(0,0,0,0.12)] transition-all flex gap-5">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${tint(item.href)}`}>
                <item.icon className="w-5 h-5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0"><span className="font-serif font-semibold text-xl text-stone-900">{item.label}</span>{soon(item)}</span>
                    <ArrowRight className="w-4 h-4 text-stone-300 group-hover:text-[#E1567A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </span>
                <span className="block text-sm text-stone-500 leading-relaxed">{item.description}</span>
            </span>
        </Link>
    );

    // A page in the grouped list: a link, or (while editing) a star to pin / unpin it
    const row = (item: NavItem) => {
        const on = shortcuts.includes(item.href);
        const inner = (
            <>
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tint(item.href)}`}>
                    <item.icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1 text-left">
                    <span className="flex items-center gap-2 text-[15px] font-semibold text-stone-900">{item.label}{soon(item)}</span>
                    <span className="block t-meta text-[13px] leading-snug">{item.description}</span>
                </span>
            </>
        );
        if (editing) {
            return (
                <button key={item.href} type="button" onClick={() => toggle(item.href)} aria-pressed={on}
                    className={`w-full flex items-center gap-4 px-5 py-3.5 transition-colors ${on ? 'bg-amber-50/60' : 'hover:bg-stone-50'}`}>
                    {inner}
                    <Star className={`w-5 h-5 shrink-0 ${on ? 'fill-amber-400 text-amber-500' : 'text-stone-300'}`} />
                </button>
            );
        }
        return (
            <Link prefetch={false} key={item.href} href={item.href} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-stone-50 transition-colors">
                {inner}
                <ArrowRight className="w-4 h-4 text-stone-300 group-hover:text-[#E1567A] transition-colors shrink-0" />
            </Link>
        );
    };

    return (
        <div className="py-8 md:py-12 text-stone-900 font-sans">
            <div className="mx-auto px-4 max-w-5xl space-y-10">
                <header className="space-y-1.5 border-b border-stone-200 pb-6 text-center sm:text-left">
                    <p className="t-label text-[#E1567A] whitespace-nowrap">
                        {isOwner ? 'Administration' : 'Espace chef'}{today && <span className="text-stone-400"> · {today}</span>}
                    </p>
                    <h1 className="t-page-title">Bonjour{firstName ? ` ${firstName}` : ''}</h1>
                </header>

                {refused && (
                    <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-3 text-sm">
                        Cette page est réservée à Elisa.
                    </div>
                )}

                {/* The day: clients, route, dish sheets */}
                <Link prefetch={false}
                    href="/admin/aujourd-hui"
                    className="group relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-5 rounded-3xl bg-stone-900 text-white p-6 sm:p-8"
                >
                    {/* Phone: black and pink meet in the middle · Desktop: pink grows strong on the right */}
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-stone-900 from-35% to-[#E1567A]/80 sm:from-0% sm:via-stone-900/80 sm:to-[#E1567A]/70" />
                    <span aria-hidden className="hidden sm:block absolute -right-10 top-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-[#E1567A]/60 blur-3xl" />
                    <span className="relative flex items-center gap-5">
                        <span className="w-12 h-12 rounded-2xl bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                            <Navigation className="w-5 h-5 text-[#F4A0B5]" strokeWidth={1.75} />
                        </span>
                        <span className="space-y-1">
                            <span className="block font-serif font-semibold text-2xl sm:text-[28px] leading-tight">Aujourd&apos;hui</span>
                            <span className="block text-sm text-stone-300">Vos séances du jour, l&apos;itinéraire et les fiches cuisine.</span>
                        </span>
                    </span>
                    <span className="relative self-center flex items-center justify-center gap-2 rounded-full bg-white text-stone-900 text-sm font-semibold h-10 px-5 group-hover:gap-3 transition-all">
                        Ouvrir <ArrowRight className="w-4 h-4 text-[#E1567A]" />
                    </span>
                </Link>

                {/* What needs attention now (at most four things, can be folded) */}
                <TodoCard />

                <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                        <h2 className="t-label">Mes raccourcis</h2>
                        <button type="button" onClick={() => setEditing(e => !e)}
                            className={`flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold border transition-colors ${editing ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-600 border-stone-200 hover:border-stone-300'}`}>
                            {editing ? <><Check className="w-3.5 h-3.5" /> Terminé</> : <><Pencil className="w-3.5 h-3.5" /> Modifier</>}
                        </button>
                    </div>
                    {editing && <p className="text-sm text-stone-500 px-1">Touchez l’étoile d’une page ci-dessous pour l’ajouter à vos raccourcis ou l’en retirer.</p>}
                    {pinned.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{pinned.map(bigCard)}</div>
                    ) : (
                        <button type="button" onClick={() => setEditing(true)} className="w-full rounded-3xl border-2 border-dashed border-stone-200 p-6 text-sm text-stone-500 hover:border-stone-300">
                            Aucun raccourci. Choisissez les pages que vous utilisez le plus.
                        </button>
                    )}
                </section>

                <section className="space-y-3">
                    <h2 className="t-label px-1">{editing ? 'Toutes les pages' : 'Autres pages'}</h2>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-5">
                        {groups.map(group => {
                            // Editing shortcuts: every page. Otherwise: the pages not pinned, without the tucked-away ones
                            const items = editing ? group.items : group.items.filter(i => !shortcuts.includes(i.href) && !isTucked(i, paused));
                            if (items.length === 0) return null;
                            return (
                                <div key={group.id} className="space-y-2">
                                    <p className="text-sm font-semibold text-stone-700 px-1">{group.title}</p>
                                    <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                                        {items.map(row)}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {!editing && (() => {
                        const tucked = groups.flatMap(g => g.items).filter(i => isTucked(i, paused) && !shortcuts.includes(i.href));
                        if (!tucked.length) return null;
                        return (
                            <div className="pt-2 space-y-2">
                                <button type="button" onClick={() => setShowMore(v => !v)} aria-expanded={showMore} className="px-1 text-sm font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1">
                                    Plus d’outils <span className="text-stone-400 font-normal">({tucked.length})</span>
                                    <ChevronDown className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`} />
                                </button>
                                {showMore && <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">{tucked.map(row)}</div>}
                            </div>
                        );
                    })()}
                </section>
            </div>
            {toastElement}
        </div>
    );
}
