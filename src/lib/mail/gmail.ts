/**
 * Gmail, straight from the app (no n8n): Google sign-in once (« Connecter Gmail »), then e-mails
 * sent through the Gmail API as that account. They appear in its « Envoyés » folder and replies
 * come back to its inbox, exactly as if Elisa had written them.
 *
 * Needs a Google OAuth client (same Google Cloud project as the calendar):
 * GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET. Scope: gmail.send only (send, never read).
 */

export const GMAIL_SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/gmail.send'];

export function oauthConfigured(): boolean {
    return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

export const callbackUrl = (origin: string) => `${origin}/api/admin/mail/callback`;

export function authUrl(origin: string, state: string, loginHint?: string): string {
    const params = new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID || '',
        redirect_uri: callbackUrl(origin),
        response_type: 'code',
        scope: GMAIL_SCOPES.join(' '),
        access_type: 'offline',   // a refresh token, to send later without signing in again
        prompt: 'consent',        // always give one back, even on a second connection
        include_granted_scopes: 'true',
        state
    });
    if (loginHint) params.set('login_hint', loginHint);
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface TokenResponse { access_token?: string; refresh_token?: string; expires_in?: number; id_token?: string; scope?: string; error?: string; error_description?: string }

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID || '', client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '', ...body }),
        signal: AbortSignal.timeout(15000)
    });
    return res.json().catch(() => ({ error: `http_${res.status}` }));
}

/** After the Google screen: the code becomes a refresh token, and we learn which address it is. */
export async function exchangeCode(code: string, origin: string): Promise<{ refreshToken: string; email: string; scope: string }> {
    const t = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: callbackUrl(origin) });
    if (!t.refresh_token || !t.id_token) throw new Error(t.error_description || t.error || 'Google n’a pas donné d’accès');
    if (!(t.scope || '').includes('gmail.send')) throw new Error('L’autorisation d’envoyer des e-mails n’a pas été cochée.');
    // The id_token comes straight from Google over HTTPS: its payload says which account signed in
    const payload = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString('utf8')) as { email?: string; email_verified?: boolean };
    if (!payload.email) throw new Error('Adresse Gmail inconnue');
    return { refreshToken: t.refresh_token, email: payload.email.toLowerCase(), scope: t.scope || '' };
}

export class GmailAuthError extends Error {}

/** A short-lived access token from the stored refresh token. */
export async function accessToken(refreshToken: string): Promise<string> {
    const t = await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' });
    if (t.error === 'invalid_grant') throw new GmailAuthError('Gmail a retiré l’accès (mot de passe changé ou accès révoqué) : reconnectez Gmail.');
    if (!t.access_token) throw new Error(t.error_description || t.error || 'Gmail ne répond pas');
    return t.access_token;
}

export async function revoke(refreshToken: string): Promise<void> {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: 'POST', signal: AbortSignal.timeout(10000) }).catch(() => undefined);
}

// ---------------------------------------------------------------- the e-mail itself (MIME)

export interface MimeInput {
    from: { email: string; name?: string };
    to: { email: string; name?: string } | { email: string; name?: string }[];
    replyTo?: string;
    subject: string;
    html: string;
    text?: string;
    attachments?: { fileName: string; mimeType: string; content: Buffer }[];
}

const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();
const encWord = (v: string) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=`);
const address = (a: { email: string; name?: string }) => (a.name ? `${encWord(oneLine(a.name).replace(/"/g, ''))} <${oneLine(a.email)}>` : oneLine(a.email));
const b64lines = (buf: Buffer) => buf.toString('base64').replace(/.{76}/g, '$&\r\n');

/** The raw e-mail (RFC 822): text + HTML versions, then the attachments. */
export function buildMime(m: MimeInput): Buffer {
    const mixed = `mixed_${Math.random().toString(36).slice(2)}`;
    const alt = `alt_${Math.random().toString(36).slice(2)}`;
    const text = m.text || m.html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').trim();
    const lines = [
        `From: ${address(m.from)}`,
        `To: ${(Array.isArray(m.to) ? m.to : [m.to]).map(address).join(', ')}`,
        ...(m.replyTo ? [`Reply-To: ${oneLine(m.replyTo)}`] : []),
        `Subject: ${encWord(oneLine(m.subject))}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/mixed; boundary="${mixed}"`,
        '',
        `--${mixed}`,
        `Content-Type: multipart/alternative; boundary="${alt}"`,
        '',
        `--${alt}`,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        b64lines(Buffer.from(text, 'utf8')),
        `--${alt}`,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        b64lines(Buffer.from(m.html, 'utf8')),
        `--${alt}--`
    ];
    for (const a of m.attachments || []) {
        const name = encWord(oneLine(a.fileName).replace(/"/g, ''));
        lines.push(
            `--${mixed}`,
            `Content-Type: ${oneLine(a.mimeType)}; name="${name}"`,
            `Content-Disposition: attachment; filename="${name}"`,
            'Content-Transfer-Encoding: base64',
            '',
            b64lines(a.content)
        );
    }
    lines.push(`--${mixed}--`, '');
    return Buffer.from(lines.join('\r\n'), 'utf8');
}

/** Sends a raw e-mail as the connected account. Returns Gmail's message id. */
export async function sendRaw(token: string, raw: Buffer): Promise<string> {
    const res = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'message/rfc822' },
        body: new Uint8Array(raw),
        signal: AbortSignal.timeout(30000)
    });
    const d = await res.json().catch(() => ({})) as { id?: string; error?: { message?: string; status?: string } };
    if (res.status === 401 || res.status === 403) throw new GmailAuthError(`Gmail refuse l’envoi : ${d.error?.message || res.status}. Reconnectez Gmail.`);
    if (!res.ok || !d.id) throw new Error(d.error?.message || `Gmail a répondu ${res.status}`);
    return d.id;
}
