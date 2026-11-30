/**
 * Test mode: every deployment except the live site (Vercel previews of a branch, local runs).
 * In test mode the app never writes to the outside world:
 * - no n8n webhook (leads, choices e-mails, gift cards, subscriptions): the automations don't run;
 * - Google Calendar is read-only (the planning still reads Elisa's calendar);
 * - no e-mails, no Google Sheets writes;
 * - leads are flagged « test », and what a test creates can be deleted in one click (Leads page).
 * The live site is VERCEL_ENV=production (and a « preview » of main, which is never used).
 */
export function isTestEnvironment(): boolean {
    const env = process.env.VERCEL_ENV;
    if (env === 'production') return false;
    if (env === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'main') return false;
    return true;
}

export const TEST_MODE_MESSAGE = 'Aperçu de test : action désactivée (rien n’est envoyé à n8n, Google ou par e-mail).';

/** In the browser: true only on the real domain (used by the price simulator before calling n8n). */
export function isLiveSiteHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return h === 'elisabatchcooking.com' || h === 'www.elisabatchcooking.com';
}
