'use client';

/**
 * The visitor's answer to the cookie banner, kept in this browser only.
 * Microsoft Clarity (visit recordings, which sets cookies) only starts after "Accepter".
 * Vercel Analytics sets no cookie and needs no consent.
 */
export type Consent = 'accepted' | 'refused';

const KEY = 'elisa-cookie-consent';
const EVENT = 'elisa-cookie-consent';
/** Asked again after 6 months, as the CNIL recommends */
const MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;

export function readConsent(): Consent | null {
    try {
        const raw = window.localStorage.getItem(KEY);
        if (!raw) return null;
        const { value, at } = JSON.parse(raw) as { value: Consent; at: number };
        if (value !== 'accepted' && value !== 'refused') return null;
        if (!at || Date.now() - at > MAX_AGE_MS) return null;
        return value;
    } catch {
        return null;
    }
}

export function saveConsent(value: Consent | null) {
    try {
        if (value) window.localStorage.setItem(KEY, JSON.stringify({ value, at: Date.now() }));
        else window.localStorage.removeItem(KEY);
    } catch {
        // Private browsing without storage: the choice holds for this page only
    }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: value }));
}

/** Calls back with the new answer (null = asked again) whenever it changes */
export function onConsentChange(callback: (value: Consent | null) => void) {
    const handler = (e: Event) => callback((e as CustomEvent<Consent | null>).detail);
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
}

/** Opens the banner again (footer link "Gérer les cookies") */
export function reopenCookieBanner() {
    saveConsent(null);
}

/** Pages where nothing is recorded and the banner is not shown (client data, admin) */
export const PRIVATE_PREFIXES = ['/admin', '/choisir', '/reserver', '/welcome-villa'];
export function isPrivatePath(pathname: string | null) {
    return PRIVATE_PREFIXES.some(p => pathname?.startsWith(p));
}
