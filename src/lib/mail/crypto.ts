import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

/**
 * The Gmail refresh token is stored encrypted (AES-256-GCM). The key lives only in the
 * MAIL_TOKEN_KEY environment variable (any long random text), never in the database: someone who
 * reads the database alone can't send e-mails as Elisa.
 */
function key(): Buffer {
    const secret = process.env.MAIL_TOKEN_KEY;
    if (!secret || secret.length < 24) {
        throw new Error('MAIL_TOKEN_KEY manquant (au moins 24 caractères) dans les variables Vercel.');
    }
    return createHash('sha256').update(secret).digest();
}

export function encryptionReady(): boolean {
    const s = process.env.MAIL_TOKEN_KEY;
    return Boolean(s && s.length >= 24);
}

export function encryptSecret(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

export function decryptSecret(stored: string): string {
    const [v, iv, tag, data] = stored.split(':');
    if (v !== 'v1' || !iv || !tag || !data) throw new Error('Jeton Gmail illisible : reconnectez Gmail.');
    try {
        const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
        decipher.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
    } catch {
        throw new Error('Jeton Gmail illisible (MAIL_TOKEN_KEY a changé ?) : reconnectez Gmail.');
    }
}
