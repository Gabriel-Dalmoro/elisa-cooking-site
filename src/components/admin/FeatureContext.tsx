'use client';

import React, { createContext, useContext } from 'react';

/** Modules built but not switched on yet on this site (e.g. 'booking'): their pages show « Bientôt ». */
const PausedModules = createContext<string[]>([]);

export function PausedModulesProvider({ value, children }: { value: string[]; children: React.ReactNode }) {
    return <PausedModules.Provider value={value}>{children}</PausedModules.Provider>;
}

export function usePausedModules(): string[] {
    return useContext(PausedModules);
}

export function SoonBadge() {
    return <span className="shrink-0 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-px text-[11px] font-semibold">Bientôt</span>;
}
