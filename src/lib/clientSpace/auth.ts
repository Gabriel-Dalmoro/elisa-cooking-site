import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { getSupabaseAdmin } from '../supabase/admin';
import { createSupabaseServerClient } from '../supabase/server';
import { getClientById } from '../db/clients';
import { isPreviewWithoutLogin } from '../previewAccess';
import type { ClientProfile } from '../types/cooking-ops';

/**
 * « Mon espace »: client accounts (migration 020).
 *
 * A client signs in with e-mail + password (Supabase Auth, the same service as the team, kept
 * apart by app_metadata.kind = 'client', which only the server can set; the middleware keeps
 * those accounts out of the admin). Nobody signs up alone: the chef invites a client (welcome
 * link, 7 days) and a forgotten password gets a reset link (1 hour). Links are single use and
 * only their hash is stored.
 */
export const CLIENT_KIND = 'client';
export const WELCOME_DAYS = 7;
export const RESET_HOURS = 1;
export const MIN_PASSWORD = 8;

/** Preview only: the client whose space is being looked at (« Aperçu : voir comme… »). */
export const PREVIEW_CLIENT_COOKIE = 'preview_client_as';

const db = () => getSupabaseAdmin();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const now = () => new Date().toISOString();

export interface CurrentClient {
    client: ClientProfile;
    userId: string | null;
    email: string | null;
    /** Preview look-alike: nothing it does is saved (see canWrite). */
    preview: boolean;
}

export const canWrite = (c: CurrentClient) => !c.preview;

function explain(message: string): string {
    return /client_accounts|client_auth_links|dish_ratings/.test(message) ? 'Lancez la migration 020 dans Supabase.' : message;
}

/** The signed-in client, or null. On a preview: also the client picked in « Aperçu ». */
export async function getCurrentClient(): Promise<CurrentClient | null> {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (user && user.app_metadata?.kind === CLIENT_KIND) {
        const { data } = await db().from('client_accounts').select('client_id').eq('user_id', user.id).limit(1).maybeSingle();
        const clientId = (data as { client_id: string } | null)?.client_id;
        const client = clientId ? await getClientById(clientId) : null;
        if (client) return { client, userId: user.id, email: user.email || null, preview: false };
    }
    if (isPreviewWithoutLogin((await headers()).get('host'))) {
        const id = (await cookies()).get(PREVIEW_CLIENT_COOKIE)?.value;
        const client = id ? await getClientById(id).catch(() => null) : null;
        if (client) return { client, userId: null, email: client.email || null, preview: true };
    }
    return null;
}

// ---------------------------------------------------------------- accounts (admin side)

export interface AccountStatus {
    state: 'none' | 'invited' | 'active';
    email: string | null;
    invitedAt: string | null;
    activatedAt: string | null;
    lastLoginAt: string | null;
}

export async function accountStatus(clientId: string): Promise<AccountStatus> {
    const { data, error } = await db().from('client_accounts').select('email, invited_at, activated_at, last_login_at').eq('client_id', clientId).maybeSingle();
    if (error) throw new Error(explain(error.message));
    const r = data as { email: string; invited_at: string; activated_at: string | null; last_login_at: string | null } | null;
    if (!r) return { state: 'none', email: null, invitedAt: null, activatedAt: null, lastLoginAt: null };
    return { state: r.activated_at ? 'active' : 'invited', email: r.email, invitedAt: r.invited_at, activatedAt: r.activated_at, lastLoginAt: r.last_login_at };
}

/** True once the client has set a password: their old /choisir link then asks them to sign in. */
export async function hasActiveAccount(clientId: string): Promise<boolean> {
    const { data, error } = await db().from('client_accounts').select('activated_at').eq('client_id', clientId).maybeSingle();
    if (error) return false; // migration not run yet: the old link keeps working
    return Boolean((data as { activated_at: string | null } | null)?.activated_at);
}

async function findAuthUserByEmail(email: string) {
    for (let page = 1; page <= 20; page++) {
        const { data, error } = await db().auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw new Error(error.message);
        const hit = data.users.find(u => (u.email || '').toLowerCase() === email);
        if (hit) return hit;
        if (data.users.length < 200) return null;
    }
    return null;
}

/**
 * Creates (or re-uses) the client's login and a fresh welcome link. The client then picks a
 * password from that link. Never touches a team account: an e-mail already used by the team is refused.
 */
export async function inviteClient(clientId: string, invitedBy: string | null): Promise<{ token: string; email: string; firstName: string }> {
    const client = await getClientById(clientId);
    if (!client) throw new Error('Client introuvable');
    const email = (client.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Ajoutez d’abord l’e-mail du client sur sa fiche.');

    const { data: existing, error: readError } = await db().from('client_accounts').select('user_id, email').eq('client_id', clientId).maybeSingle();
    if (readError) throw new Error(explain(readError.message));
    let userId = (existing as { user_id: string } | null)?.user_id || null;

    if (userId && (existing as { email: string }).email !== email) {
        // The e-mail changed on the client's file: the login follows it
        const { error } = await db().auth.admin.updateUserById(userId, { email, email_confirm: true });
        if (error) throw new Error(/already|registered|exists/i.test(error.message) ? 'Cette adresse est déjà utilisée par un autre compte.' : error.message);
    }
    if (!userId) {
        const created = await db().auth.admin.createUser({
            email, email_confirm: true, password: randomBytes(24).toString('base64url'),
            app_metadata: { kind: CLIENT_KIND }, user_metadata: { display_name: client.name }
        });
        if (created.error) {
            if (!/already|registered|exists/i.test(created.error.message)) throw new Error(created.error.message);
            const other = await findAuthUserByEmail(email);
            if (!other || other.app_metadata?.kind !== CLIENT_KIND) {
                throw new Error('Cette adresse est déjà celle d’un compte de l’équipe. Utilisez une autre adresse pour le client.');
            }
            userId = other.id;
        } else {
            userId = created.data.user.id;
        }
    }
    const { error } = await db().from('client_accounts').upsert(
        { user_id: userId, client_id: clientId, email, invited_at: now(), invited_by: invitedBy },
        { onConflict: 'client_id' }
    );
    if (error) throw new Error(explain(error.message));
    const token = await createLink(userId, 'welcome');
    return { token, email, firstName: client.name.split(/\s+/)[0] };
}

/** Stops the client's access: the login is deleted (the client record and its history stay). */
export async function revokeClient(clientId: string): Promise<void> {
    const { data } = await db().from('client_accounts').select('user_id').eq('client_id', clientId).maybeSingle();
    const userId = (data as { user_id: string } | null)?.user_id;
    if (!userId) return;
    await db().from('client_accounts').delete().eq('client_id', clientId);
    const { count } = await db().from('client_accounts').select('client_id', { count: 'exact', head: true }).eq('user_id', userId);
    if (!count) await db().auth.admin.deleteUser(userId);
}

// ---------------------------------------------------------------- welcome / reset links

async function createLink(userId: string, kind: 'welcome' | 'reset'): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const ms = kind === 'welcome' ? WELCOME_DAYS * 86400000 : RESET_HOURS * 3600000;
    // A new link replaces the older unused ones of the same kind
    await db().from('client_auth_links').update({ used_at: now() }).eq('user_id', userId).eq('kind', kind).is('used_at', null);
    const { error } = await db().from('client_auth_links').insert({ token_hash: sha(token), user_id: userId, kind, expires_at: new Date(Date.now() + ms).toISOString() });
    if (error) throw new Error(explain(error.message));
    return token;
}

/** « Mot de passe oublié »: a reset link, or nothing if no client account has that e-mail. */
export async function createResetLink(emailInput: string): Promise<{ token: string; email: string; firstName: string } | null> {
    const email = emailInput.trim().toLowerCase();
    if (!email) return null;
    const { data } = await db().from('client_accounts').select('user_id, client_id').eq('email', email).limit(1).maybeSingle();
    const row = data as { user_id: string; client_id: string } | null;
    if (!row) return null;
    const client = await getClientById(row.client_id);
    return { token: await createLink(row.user_id, 'reset'), email, firstName: (client?.name || '').split(/\s+/)[0] };
}

export type LinkCheck =
    | { ok: true; kind: 'welcome' | 'reset'; email: string; firstName: string; userId: string }
    | { ok: false; reason: 'invalid' | 'expired' | 'used' };

export async function checkLink(token: string): Promise<LinkCheck> {
    if (!/^[\w-]{20,100}$/.test(token)) return { ok: false, reason: 'invalid' };
    const { data } = await db().from('client_auth_links').select('user_id, kind, expires_at, used_at').eq('token_hash', sha(token)).maybeSingle();
    const row = data as { user_id: string; kind: 'welcome' | 'reset'; expires_at: string; used_at: string | null } | null;
    if (!row) return { ok: false, reason: 'invalid' };
    if (row.used_at) return { ok: false, reason: 'used' };
    if (Date.parse(row.expires_at) < Date.now()) return { ok: false, reason: 'expired' };
    const { data: acc } = await db().from('client_accounts').select('email, client_id').eq('user_id', row.user_id).limit(1).maybeSingle();
    const a = acc as { email: string; client_id: string } | null;
    if (!a) return { ok: false, reason: 'invalid' };
    const client = await getClientById(a.client_id);
    return { ok: true, kind: row.kind, email: a.email, firstName: (client?.name || '').split(/\s+/)[0], userId: row.user_id };
}

/** Sets the password from a link (single use), then signs the client in on this device. */
export async function applyPasswordLink(token: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
    if (password.length < MIN_PASSWORD) return { ok: false, error: `Au moins ${MIN_PASSWORD} caractères.` };
    if (password.length > 200) return { ok: false, error: 'Mot de passe trop long.' };
    const link = await checkLink(token);
    if (!link.ok) return { ok: false, error: link.reason === 'expired' ? 'Ce lien a expiré. Demandez-en un nouveau.' : 'Ce lien n’est plus valable. Demandez-en un nouveau.' };
    // Claimed first: two clicks can't both use it
    const claim = await db().from('client_auth_links').update({ used_at: now() }).eq('token_hash', sha(token)).is('used_at', null).select('token_hash');
    if (!claim.data?.length) return { ok: false, error: 'Ce lien a déjà servi. Connectez-vous ou demandez-en un nouveau.' };
    const { error } = await db().auth.admin.updateUserById(link.userId, { password });
    if (error) return { ok: false, error: /weak|short|pwned|strength/i.test(error.message) ? 'Ce mot de passe est trop simple. Essayez-en un autre.' : 'Enregistrement impossible. Réessayez.' };
    await db().from('client_accounts').update({ activated_at: now() }).eq('user_id', link.userId).is('activated_at', null);
    return signIn(link.email, password);
}

/** E-mail + password. Only client accounts can open « Mon espace » (a team login is refused here). */
export async function signIn(emailInput: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: emailInput.trim().toLowerCase(), password });
    if (error || !data.user) {
        return { ok: false, error: /rate|too many/i.test(error?.message || '') ? 'Trop d’essais. Patientez quelques minutes.' : 'E-mail ou mot de passe incorrect.' };
    }
    if (data.user.app_metadata?.kind !== CLIENT_KIND) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Ce compte est un compte de l’équipe : connectez-vous depuis l’admin.' };
    }
    await db().from('client_accounts').update({ last_login_at: now() }).eq('user_id', data.user.id);
    return { ok: true };
}

export async function signOut(): Promise<void> {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
}
