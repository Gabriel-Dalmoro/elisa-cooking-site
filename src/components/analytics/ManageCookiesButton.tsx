"use client";

import { reopenCookieBanner } from "@/lib/cookieConsent";

/** Footer link that shows the cookie banner again, so a visitor can change their answer */
export function ManageCookiesButton({ className }: { className?: string }) {
    if (!process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID) return null;
    return (
        <button type="button" onClick={reopenCookieBanner} className={className}>
            Gérer les cookies
        </button>
    );
}
