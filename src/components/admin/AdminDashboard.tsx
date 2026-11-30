'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Navigation } from 'lucide-react';
import { navFor, type NavItem } from '@/lib/adminNav';

// One colour per group, the same everywhere on the home page
const GROUP_TINT: Record<string, string> = {
    clients: 'bg-amber-50 text-amber-700',
    cuisine: 'bg-rose-50 text-[#E1567A]',
    gestion: 'bg-emerald-50 text-emerald-700',
    marketing: 'bg-violet-50 text-violet-700'
};

/**
 * The admin home: the day first, then every page grouped exactly like the left menu
 * (Clients & réservations, Cuisine, Gestion, Marketing & outils), each with what it's for.
 * Same for Elisa and her chefs: a chef just sees fewer pages.
 */
export default function AdminDashboard({
    displayName, isOwner, refused
}: {
    displayName: string | null;
    isOwner: boolean;
    refused?: boolean;
}) {
    const firstName = displayName?.split(/\s+/)[0];
    // Today's date, written in the browser (avoids a server/browser mismatch)
    const [today, setToday] = useState('');
    useEffect(() => {
        const text = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).format(new Date());
        setToday(text.charAt(0).toUpperCase() + text.slice(1));
    }, []);

    // Pages by how often they're used: daily ones big, regular ones as rows, occasional ones quiet
    const groups = navFor(isOwner ? 'owner' : 'chef').filter(g => g.title);
    const pages = groups.flatMap(g => g.items.map(item => ({ item, group: g.id })));
    const daily = pages.filter(p => p.item.use === 'daily');
    const regular = pages.filter(p => p.item.use === 'regular');
    const occasional = pages.filter(p => p.item.use === 'occasional');

    const bigCard = ({ item, group }: { item: NavItem; group: string }) => (
        <Link key={item.href} href={item.href} className="group rounded-3xl border border-stone-200 bg-white p-6 hover:border-stone-300 hover:shadow-[0_8px_30px_-12px_rgba(0,0,0,0.12)] transition-all flex gap-5">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${GROUP_TINT[group] || 'bg-stone-100 text-stone-600'}`}>
                <item.icon className="w-5 h-5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center justify-between gap-2">
                    <span className="font-serif font-semibold text-xl text-stone-900">{item.label}</span>
                    <ArrowRight className="w-4 h-4 text-stone-300 group-hover:text-[#E1567A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </span>
                <span className="block text-sm text-stone-500 leading-relaxed">{item.description}</span>
            </span>
        </Link>
    );
    const row = ({ item, group }: { item: NavItem; group: string }, quiet = false) => (
        <Link key={item.href} href={item.href} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-stone-50 transition-colors">
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${quiet ? 'bg-stone-100 text-stone-500' : GROUP_TINT[group] || 'bg-stone-100 text-stone-600'}`}>
                <item.icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
                <span className={`block text-[15px] ${quiet ? 'font-medium text-stone-700' : 'font-semibold text-stone-900'}`}>{item.label}</span>
                <span className="block t-meta text-[13px] leading-snug">{item.description}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-stone-300 group-hover:text-[#E1567A] transition-colors shrink-0" />
        </Link>
    );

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
                <Link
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

                <section className="space-y-3">
                    <h2 className="t-label px-1">Au quotidien</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {daily.filter(p => p.item.href !== '/admin' && p.item.href !== '/admin/aujourd-hui').map(bigCard)}
                    </div>
                </section>

                <div className={`grid grid-cols-1 gap-6 ${occasional.length > 0 ? 'lg:grid-cols-2' : ''}`}>
                    {regular.length > 0 && (
                        <section className="space-y-3">
                            <h2 className="t-label px-1">Chaque semaine</h2>
                            <div className="rounded-3xl border border-stone-200 bg-white divide-y divide-stone-100 overflow-hidden">
                                {regular.map(p => row(p))}
                            </div>
                        </section>
                    )}
                    {occasional.length > 0 && (
                        <section className="space-y-3">
                            <h2 className="t-label px-1">De temps en temps</h2>
                            <div className="rounded-3xl border border-stone-200 bg-white/60 divide-y divide-stone-100 overflow-hidden">
                                {occasional.map(p => row(p, true))}
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </div>
    );
}
