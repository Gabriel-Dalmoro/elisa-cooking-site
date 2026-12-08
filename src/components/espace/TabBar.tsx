'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, User } from 'lucide-react';

/** Three tabs (the guide comes next). Hidden while choosing dishes: one task per screen. */
const TABS = [
    { href: '/espace', label: 'Accueil', Icon: Home, match: (p: string) => p === '/espace' },
    { href: '/espace/plats', label: 'Mes plats', Icon: Heart, match: (p: string) => p.startsWith('/espace/plats') },
    { href: '/espace/compte', label: 'Compte', Icon: User, match: (p: string) => p.startsWith('/espace/compte') }
];

export default function TabBar() {
    const path = usePathname() || '';
    return (
        <nav aria-label="Navigation" className="fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-stone-200 pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto max-w-md grid grid-cols-3 gap-1 px-3 pt-2 pb-2">
                {TABS.map(({ href, label, Icon, match }) => {
                    const on = match(path);
                    return (
                        <Link key={href} href={href} aria-current={on ? 'page' : undefined}
                            className={`min-h-12 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] ${on ? 'text-[#C94567] font-bold' : 'text-stone-500 font-medium'}`}>
                            <Icon className="w-6 h-6" strokeWidth={1.8} fill={on && href === '/espace/plats' ? '#FBD0DA' : 'none'} />
                            {label}
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
