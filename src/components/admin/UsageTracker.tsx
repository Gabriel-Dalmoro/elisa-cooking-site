'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Alpha test insights (live site, Elisa and the chefs only — the layout decides; they agreed):
 * - which admin page is opened and how long it stays on screen;
 * - each action (a save, a send, a delete…): which one, its result, how long it took;
 * - what went wrong: a failed request, a slow load (> 4 s), a page error.
 * Never what is typed: only the action's name (« confirm »), never the content.
 */
const SLOW_MS = 4000;

let ORIGINAL_FETCH: typeof fetch | null = null;

function beacon(body: object) {
    try {
        const data = JSON.stringify(body);
        if (!navigator.sendBeacon?.('/api/admin/track', new Blob([data], { type: 'application/json' }))) {
            (ORIGINAL_FETCH || fetch)('/api/admin/track', { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => undefined);
        }
    } catch { /* never */ }
}

const device = () => (window.matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer');
const event = (e: Record<string, unknown>) => beacon({ event: { ...e, page: window.location.pathname, device: device() } });

/** Wraps fetch once, to note the app's own requests. The request itself is never changed. */
function installWatchers() {
    if (ORIGINAL_FETCH || typeof window === 'undefined') return;
    const original = window.fetch.bind(window);
    ORIGINAL_FETCH = original;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        let path = '';
        let method = 'GET';
        try {
            const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
            path = new URL(url, window.location.origin).pathname;
            method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
        } catch { /* keep defaults */ }
        if (!path.startsWith('/api/') || path.startsWith('/api/admin/track')) return original(input, init);

        const start = performance.now();
        let action: string | null = null;
        try {
            if (typeof init?.body === 'string' && init.body.length < 20000) {
                const a = JSON.parse(init.body)?.action;
                if (typeof a === 'string') action = a.slice(0, 60);
            }
        } catch { /* not JSON */ }
        const target = `${method} ${path}`;
        let res: Response;
        try {
            res = await original(input, init);
        } catch (err) {
            event({ kind: 'error', target, action, status: 0, ms: Math.round(performance.now() - start), message: err instanceof Error ? err.message : 'Réseau' });
            throw err;
        }
        try {
            const ms = Math.round(performance.now() - start);
            if (!res.ok) {
                // The error the person saw (the app's API answers { error: '…' })
                res.clone().json().then(
                    (d: { error?: unknown }) => event({ kind: 'error', target, action, status: res.status, ms, message: typeof d?.error === 'string' ? d.error : null }),
                    () => event({ kind: 'error', target, action, status: res.status, ms, message: null })
                );
            } else if (method !== 'GET') {
                event({ kind: 'action', target, action, status: res.status, ms });
            } else if (ms > SLOW_MS) {
                event({ kind: 'slow', target, status: res.status, ms });
            }
        } catch { /* never get in the way */ }
        return res;
    };
    window.addEventListener('error', e => {
        event({ kind: 'error', target: 'page', message: `${e.message || 'Erreur'}${e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''}` });
    });
    window.addEventListener('unhandledrejection', e => {
        const r = e.reason;
        event({ kind: 'error', target: 'page', message: r instanceof Error ? r.message : String(r).slice(0, 300) });
    });
}

export default function UsageTracker() {
    const pathname = usePathname() || '';
    useEffect(() => { installWatchers(); }, []);
    useEffect(() => {
        if (!pathname.startsWith('/admin') || pathname.startsWith('/admin/login')) return;
        const id = crypto.randomUUID();
        let visibleMs = 0;
        let since = document.visibilityState === 'visible' ? Date.now() : 0;
        const elapsed = () => visibleMs + (since ? Date.now() - since : 0);
        beacon({ id, path: pathname, device: device() });

        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                if (since) { visibleMs += Date.now() - since; since = 0; }
                beacon({ id, seconds: visibleMs / 1000 });
            } else since = Date.now();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            beacon({ id, seconds: elapsed() / 1000 });
        };
    }, [pathname]);
    return null;
}
