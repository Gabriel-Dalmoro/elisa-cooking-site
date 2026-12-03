'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Records which admin page is opened and how long it stays on screen (live site, Elisa and the
 * chefs only — the layout decides). Nothing typed on the page is sent.
 */
export default function UsageTracker() {
    const pathname = usePathname() || '';
    useEffect(() => {
        if (!pathname.startsWith('/admin') || pathname.startsWith('/admin/login')) return;
        const id = crypto.randomUUID();
        const device = window.matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer';
        let visibleMs = 0;
        let since = document.visibilityState === 'visible' ? Date.now() : 0;
        const send = (body: object) => {
            const data = JSON.stringify(body);
            if (!navigator.sendBeacon?.('/api/admin/track', new Blob([data], { type: 'application/json' }))) {
                fetch('/api/admin/track', { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => undefined);
            }
        };
        const elapsed = () => visibleMs + (since ? Date.now() - since : 0);
        send({ id, path: pathname, device });

        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                if (since) { visibleMs += Date.now() - since; since = 0; }
                send({ id, seconds: visibleMs / 1000 });
            } else since = Date.now();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            send({ id, seconds: elapsed() / 1000 });
        };
    }, [pathname]);
    return null;
}
