'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * The public website's frame (promo banner, header, footer). The admin is an app with its own
 * frame (left menu), so on /admin pages only the page itself is shown.
 */
export function SiteFrame({ promo, navbar, footer, hasPromo, children }: {
    promo: React.ReactNode;
    navbar: React.ReactNode;
    footer: React.ReactNode;
    hasPromo: boolean;
    children: React.ReactNode;
}) {
    const pathname = usePathname() || '';
    // The admin, the client's booking page (one focused screen, like Calendly) and « Mon espace » (an app) have their own frame
    if (pathname.startsWith('/admin') || pathname.startsWith('/reserver') || pathname === '/espace' || pathname.startsWith('/espace/')) return <>{children}</>;
    return (
        <>
            {promo}
            {navbar}
            <div className={cn('transition-all duration-300', hasPromo ? 'pt-[19rem] lg:pt-40' : 'pt-20')}>
                {children}
            </div>
            {footer}
        </>
    );
}
