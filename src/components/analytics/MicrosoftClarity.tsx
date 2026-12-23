"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { clarity } from "react-microsoft-clarity";
import { Consent, isPrivatePath, onConsentChange, readConsent } from "@/lib/cookieConsent";

/**
 * Microsoft Clarity (visit recordings and heatmaps). It sets cookies, so it only starts once the
 * visitor has said yes on the cookie banner, and never on pages showing client personal data.
 */
export function MicrosoftClarity() {
    const pathname = usePathname();
    const isPrivate = isPrivatePath(pathname);
    const [consent, setConsent] = useState<Consent | null>(null);

    useEffect(() => {
        setConsent(readConsent());
        return onConsentChange(setConsent);
    }, []);

    useEffect(() => {
        // You can find your Project ID at https://clarity.microsoft.com/projects/view/settings/overview
        const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
        if (!projectId) return;

        if (isPrivate || consent !== "accepted") {
            // Stop recording if the visitor navigated to a private page, or took back their yes
            if (clarity.hasStarted()) {
                if (consent !== "accepted") clarity.consent(false);
                clarity.stop();
            }
            if (consent === "refused") clearClarityCookies();
        } else if (!clarity.hasStarted()) {
            clarity.init(projectId);
            clarity.consent(true);
        } else {
            clarity.consent(true);
            clarity.start();
        }
    }, [isPrivate, consent]);

    return null;
}

function clearClarityCookies() {
    const host = window.location.hostname;
    const domains = ["", host, `.${host.replace(/^www\./, "")}`];
    for (const name of ["_clck", "_clsk", "CLID", "ANONCHK", "MR", "MUID", "SM"]) {
        for (const domain of domains) {
            document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}`;
        }
    }
}
