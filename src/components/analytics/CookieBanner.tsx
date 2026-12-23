"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie } from "lucide-react";
import { Consent, isPrivatePath, onConsentChange, readConsent, saveConsent } from "@/lib/cookieConsent";

/**
 * Asks once whether visits may be measured with Microsoft Clarity (cookies).
 * "Refuser" is as easy as "Accepter", as French rules (CNIL) require. Nothing is recorded before a yes.
 */
export function CookieBanner() {
    const pathname = usePathname();
    // undefined until the browser has been read, so the banner never flashes for someone who already chose
    const [consent, setConsent] = useState<Consent | null | undefined>(undefined);

    useEffect(() => {
        setConsent(readConsent());
        return onConsentChange(setConsent);
    }, []);

    // Only asked when Clarity is set up, and never on private pages (admin, client links)
    if (!process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID) return null;
    if (consent !== null || isPrivatePath(pathname)) return null;

    return (
        <div
            role="dialog"
            aria-live="polite"
            aria-label="Cookies"
            className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-md rounded-3xl border border-stone-200 bg-white/95 p-4 md:p-5 shadow-2xl backdrop-blur md:inset-x-auto md:left-6 md:bottom-6 print:hidden"
        >
            <div className="flex items-start gap-3">
                <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-brand-rose" aria-hidden="true" />
                <p className="text-[13px] leading-snug text-stone-600 md:text-sm md:leading-relaxed">
                    Avec votre accord, nous mesurons les visites (Microsoft Clarity) pour améliorer le site.
                    Rien n’est enregistré si vous refusez.{" "}
                    <Link href="/politique-de-confidentialite" className="font-semibold text-stone-900 underline underline-offset-2">
                        En savoir plus
                    </Link>
                </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 md:mt-4">
                <button
                    type="button"
                    onClick={() => saveConsent("refused")}
                    className="h-10 rounded-full border border-stone-300 bg-white text-sm font-bold text-stone-700 transition-colors hover:bg-stone-50"
                >
                    Refuser
                </button>
                <button
                    type="button"
                    onClick={() => saveConsent("accepted")}
                    className="h-10 rounded-full bg-stone-900 text-sm font-bold text-white transition-colors hover:bg-stone-800"
                >
                    Accepter
                </button>
            </div>
        </div>
    );
}
