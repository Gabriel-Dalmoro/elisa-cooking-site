'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, ChevronDown, ChevronsLeft, ChevronsRight, LogOut, Menu, MoreHorizontal, X } from 'lucide-react';
import { bottomTabsFor, isActive, isTucked, navFor, type NavItem, type StaffRole } from '@/lib/adminNav';
import { ShortcutsProvider, useShortcuts } from './ShortcutsContext';
import { SoonBadge, usePausedModules } from './FeatureContext';
import FeedbackButton from './FeedbackButton';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { getBuildInfo } from '@/lib/version';

const COLLAPSE_KEY = 'admin-nav-collapsed';

/**
 * The admin app frame: a left menu grouped by activity (open by default, collapsible to icons,
 * remembered in this browser), and on a phone a top bar with the menu and a bottom bar with the
 * 4 most-used pages. The login page has no frame.
 */
type ShellProps = { role: StaffRole | null; displayName: string | null; businessName: string; developer?: boolean; children: React.ReactNode };

export default function AdminShell(props: ShellProps) {
    const pathname = usePathname() || '';
    if (!props.role || pathname.startsWith('/admin/login')) return <>{props.children}</>;
    return (
        <ShortcutsProvider role={props.role}>
            <Frame {...props} role={props.role} />
        </ShortcutsProvider>
    );
}

function Frame({ role, displayName, businessName, developer, children }: ShellProps & { role: StaffRole }) {
    const pathname = usePathname() || '';
    const { shortcuts } = useShortcuts();
    const paused = usePausedModules();
    const router = useRouter();
    const [collapsed, setCollapsed] = useState(false);
    const [drawer, setDrawer] = useState(false);
    const [showMore, setShowMore] = useState(false);
    const build = getBuildInfo();

    useEffect(() => {
        try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1'); } catch { /* private mode */ }
    }, []);
    useEffect(() => { setDrawer(false); }, [pathname]);

    const toggle = () => {
        setCollapsed(c => {
            try { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); } catch { /* private mode */ }
            return !c;
        });
    };

    const groups = navFor(role);
    const tabs = bottomTabsFor(role, shortcuts);
    const firstName = displayName?.split(/\s+/)[0] || (role === 'owner' ? 'Elisa' : 'Chef');

    const logout = async () => {
        await createSupabaseBrowserClient().auth.signOut();
        router.replace('/admin/login');
        router.refresh();
    };

    // The pages used now and then (and those not switched on yet) wait under « Plus d'outils »
    const tucked = groups.flatMap(g => g.items).filter(i => isTucked(i, paused));
    const onTucked = tucked.some(i => isActive(i.href, pathname));
    const moreOpen = showMore || onTucked;

    const link = (item: NavItem, compact: boolean) => {
        const active = isActive(item.href, pathname);
        return (
            <Link prefetch={false}
                key={item.href}
                href={item.href}
                title={compact ? item.label : undefined}
                className={`flex items-center gap-3 rounded-xl text-sm transition-colors ${compact ? 'justify-center h-10 w-10 mx-auto' : 'h-10 px-3'} ${
                    active ? 'bg-rose-50 text-[#c94567] font-semibold' : 'text-stone-600 font-medium hover:bg-stone-100 hover:text-stone-900'
                }`}
            >
                <item.icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#E1567A]' : 'text-stone-400'}`} strokeWidth={1.9} />
                {!compact && <span className="truncate flex-1">{item.label}</span>}
                {!compact && paused.includes(item.module) && <SoonBadge />}
            </Link>
        );
    };

    const menu = (compact: boolean) => (
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
            {groups.map(group => {
                const items = group.items.filter(i => !isTucked(i, paused));
                if (!items.length) return null;
                return (
                    <div key={group.id} className="space-y-0.5">
                        {group.title && !compact && <p className="t-label px-3 pb-1.5 text-[11px]">{group.title}</p>}
                        {group.title && compact && <div className="mx-3 mb-2 border-t border-stone-200" />}
                        {items.map(item => link(item, compact))}
                    </div>
                );
            })}
            {tucked.length > 0 && (
                <div className="space-y-0.5">
                    {compact ? <div className="mx-3 mb-2 border-t border-stone-200" /> : (
                        <button type="button" onClick={() => setShowMore(v => !v)} aria-expanded={moreOpen}
                            className="w-full flex items-center gap-3 h-10 px-3 rounded-xl text-sm font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-900">
                            <MoreHorizontal className="w-[18px] h-[18px] text-stone-400" strokeWidth={1.9} />
                            <span className="flex-1 text-left">Plus d’outils</span>
                            <ChevronDown className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                        </button>
                    )}
                    {(compact || moreOpen) && <div className={compact ? 'space-y-0.5' : 'pl-3 space-y-0.5'}>{tucked.map(item => link(item, compact))}</div>}
                </div>
            )}
            {/* Gabriel's own page: only shown to the developer login (DEVELOPER_EMAILS), nobody else */}
            {developer && (
                <div className="space-y-0.5">
                    {!compact ? <p className="t-label px-3 pb-1.5 text-[11px] text-violet-600">Développeur</p> : <div className="mx-3 mb-2 border-t border-violet-200" />}
                    <Link prefetch={false} href="/admin/usage" title={compact ? 'Usage de l’admin' : undefined}
                        className={`flex items-center gap-3 rounded-xl text-sm transition-colors ${compact ? 'justify-center h-10 w-10 mx-auto' : 'h-10 px-3'} ${
                            isActive('/admin/usage', pathname) ? 'bg-violet-50 text-violet-700 font-semibold' : 'text-stone-600 font-medium hover:bg-stone-100'
                        }`}>
                        <BarChart3 className="w-[18px] h-[18px] shrink-0 text-violet-500" strokeWidth={1.9} />
                        {!compact && <span className="truncate flex-1">Usage de l’admin</span>}
                        {!compact && <span className="rounded-full bg-violet-100 text-violet-700 px-1.5 py-px text-[10px] font-bold uppercase">Dev</span>}
                    </Link>
                </div>
            )}
        </nav>
    );

    const brand = (compact: boolean) => (
        <Link prefetch={false} href="/admin" className={`flex items-center gap-2.5 ${compact ? 'justify-center' : ''}`}>
            <Image src="/icon.png" alt="" width={30} height={30} className="rounded-lg" />
            {!compact && <span className="font-bold text-[15px] tracking-tight text-stone-900 truncate">{businessName}</span>}
        </Link>
    );

    const account = (compact: boolean) => (
        <div className={`border-t border-stone-200 p-3 ${compact ? 'space-y-2 flex flex-col items-center' : 'space-y-2'}`}>
            {!compact && (
                <div className="px-2">
                    <p className="text-sm font-semibold text-stone-900 truncate">{firstName}</p>
                    <p className="t-meta">{role === 'owner' ? 'Administration' : 'Chef'} · v{build.version}</p>
                </div>
            )}
            <button type="button" onClick={logout} title="Déconnexion"
                className={`flex items-center gap-2 rounded-xl text-sm font-medium text-stone-500 hover:text-rose-600 hover:bg-rose-50 transition-colors ${compact ? 'h-10 w-10 justify-center' : 'h-9 px-3 w-full'}`}>
                <LogOut className="w-4 h-4" />{!compact && 'Déconnexion'}
            </button>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#FAFAF9]" style={{ '--admin-nav-w': collapsed ? '76px' : '256px' } as React.CSSProperties}>
            {/* Computer: the left menu */}
            <aside className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-white border-r border-stone-200 transition-[width] duration-200 print:hidden ${collapsed ? 'w-[76px]' : 'w-64'}`}>
                <div className={`h-16 flex items-center border-b border-stone-100 ${collapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
                    {brand(collapsed)}
                    {!collapsed && (
                        <button type="button" onClick={toggle} title="Réduire le menu" className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100">
                            <ChevronsLeft className="w-4 h-4" />
                        </button>
                    )}
                </div>
                {collapsed && (
                    <button type="button" onClick={toggle} title="Agrandir le menu" className="mx-auto mt-3 p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100">
                        <ChevronsRight className="w-4 h-4" />
                    </button>
                )}
                {menu(collapsed)}
                {account(collapsed)}
            </aside>

            {/* Phone / tablet: top bar */}
            <header className="lg:hidden fixed top-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur border-b border-stone-200 flex items-center justify-between px-3 print:hidden">
                <button type="button" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu" className="h-10 w-10 flex items-center justify-center rounded-xl text-stone-700 hover:bg-stone-100">
                    <Menu className="w-5 h-5" />
                </button>
                {brand(false)}
                <span className="w-10" />
            </header>

            {/* Phone / tablet: the full menu, sliding in */}
            {drawer && (
                <div className="lg:hidden fixed inset-0 z-50 print:hidden">
                    <button type="button" aria-label="Fermer le menu" onClick={() => setDrawer(false)} className="absolute inset-0 bg-stone-900/40" />
                    <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white flex flex-col shadow-2xl">
                        <div className="h-14 flex items-center justify-between px-4 border-b border-stone-100">
                            {brand(false)}
                            <button type="button" onClick={() => setDrawer(false)} aria-label="Fermer" className="p-2 rounded-lg text-stone-500 hover:bg-stone-100"><X className="w-5 h-5" /></button>
                        </div>
                        {menu(false)}
                        {account(false)}
                    </aside>
                </div>
            )}

            {/* The page */}
            <div className={`pt-14 pb-20 lg:pt-0 lg:pb-0 transition-[padding] duration-200 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'}`}>
                {children}
            </div>

            {/* Always there, bottom right: an idea or a problem, straight to Gabriel */}
            <FeedbackButton />

            {/* Phone / tablet: the 4 most-used pages */}
            <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 pb-[env(safe-area-inset-bottom)] print:hidden">
                <div className="grid grid-cols-4 h-16">
                    {tabs.map(tab => {
                        const active = isActive(tab.href, pathname);
                        return (
                            <Link prefetch={false} key={tab.href} href={tab.href} className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? 'text-[#E1567A]' : 'text-stone-500'}`}>
                                <tab.icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                                <span className="truncate max-w-full px-1">{tab.label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
