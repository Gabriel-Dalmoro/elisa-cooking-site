'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { cleanShortcuts, type StaffRole } from '@/lib/adminNav';

/**
 * « Mes raccourcis »: the pages a person pins on their home page; the phone bar follows them.
 * Saved with the account (and kept in this browser as a quick start / for the preview).
 */
interface ShortcutsValue { shortcuts: string[]; save: (hrefs: string[]) => Promise<string | null> }
const Ctx = createContext<ShortcutsValue>({ shortcuts: [], save: async () => null });
const KEY = 'admin-shortcuts';

export function ShortcutsProvider({ role, children }: { role: StaffRole; children: React.ReactNode }) {
    const [shortcuts, setShortcuts] = useState<string[]>(() => cleanShortcuts(role, null));

    useEffect(() => {
        try {
            const cached = localStorage.getItem(KEY);
            if (cached) setShortcuts(cleanShortcuts(role, JSON.parse(cached)));
        } catch { /* private mode */ }
        fetch('/api/admin/preferences', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : null))
            .then(d => { if (d?.stored && d.shortcuts) setShortcuts(cleanShortcuts(role, d.shortcuts)); })
            .catch(() => undefined);
    }, [role]);

    const save = useCallback(async (hrefs: string[]) => {
        const next = cleanShortcuts(role, hrefs);
        setShortcuts(next);
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
        try {
            const res = await fetch('/api/admin/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shortcuts: next }) });
            if (!res.ok) return (await res.json().catch(() => ({}))).error || 'Raccourcis gardés sur cet appareil seulement';
        } catch {
            return 'Raccourcis gardés sur cet appareil seulement';
        }
        return null;
    }, [role]);

    return <Ctx.Provider value={{ shortcuts, save }}>{children}</Ctx.Provider>;
}

export const useShortcuts = () => useContext(Ctx);
