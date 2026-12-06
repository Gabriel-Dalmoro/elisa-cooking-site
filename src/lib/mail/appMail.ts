import { mailLive } from '../features';
import { getMailAccount } from './outbox';

/**
 * Moving off n8n one automation at a time: an e-mail goes through the app (connected Gmail, outbox,
 * retries) when e-mail is switched on and a Gmail is connected and working. Otherwise the caller
 * keeps using its old n8n webhook, so nothing is lost while the setup isn't finished.
 * On previews the demo Gmail counts: the message lands in the outbox as « test », nothing is sent.
 */
export async function appMailReady(): Promise<boolean> {
    if (!mailLive()) return false;
    try {
        const account = await getMailAccount();
        return !!account && !account.lastError;
    } catch {
        return false; // migration 015 not run, database hiccup: fall back to n8n
    }
}

/** The developer's address(es) (DEVELOPER_EMAILS, else FEEDBACK_EMAIL): where team feedback goes. */
export function developerEmails(): string[] {
    return (process.env.DEVELOPER_EMAILS || process.env.FEEDBACK_EMAIL || '')
        .split(',').map(e => e.trim()).filter(Boolean);
}
