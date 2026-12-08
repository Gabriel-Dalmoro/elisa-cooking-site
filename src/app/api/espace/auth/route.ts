import { NextRequest, NextResponse } from 'next/server';
import { createResetLink, getCurrentClient, PREVIEW_CLIENT_COOKIE, signIn, signOut, applyPasswordLink } from '@/lib/clientSpace/auth';
import { sendReset } from '@/lib/clientSpace/mail';
import { isPreviewWithoutLogin } from '@/lib/previewAccess';
import { getClientById } from '@/lib/db/clients';

/**
 * « Mon espace » sign-in. POST { action }:
 *   login { email, password } · forgot { email } · set-password { token, password } · logout
 *   preview-as { clientId } (previews only: look at a client's space without their password)
 * « forgot » always answers the same, so nobody can test which e-mails are clients.
 */
export async function POST(req: NextRequest) {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return NextResponse.json({ error: 'Données invalides' }, { status: 400 }); }
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    try {
        switch (body.action) {
            case 'login': {
                const r = await signIn(str(body.email), str(body.password));
                return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 401 });
            }
            case 'forgot': {
                const link = await createResetLink(str(body.email)).catch(e => { console.error('[espace] reset link:', e); return null; });
                if (link) await sendReset(link.email, link.firstName, `${req.nextUrl.origin}/espace/mot-de-passe/${link.token}`);
                return NextResponse.json({ ok: true });
            }
            case 'set-password': {
                const r = await applyPasswordLink(str(body.token), str(body.password));
                return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
            }
            case 'logout': {
                await signOut();
                const res = NextResponse.json({ ok: true });
                res.cookies.set(PREVIEW_CLIENT_COOKIE, '', { path: '/', maxAge: 0 });
                return res;
            }
            case 'preview-as': {
                if (!isPreviewWithoutLogin(req.headers.get('host'))) return NextResponse.json({ error: 'Aperçu seulement' }, { status: 403 });
                const client = await getClientById(str(body.clientId));
                if (!client) return NextResponse.json({ error: 'Client introuvable' }, { status: 404 });
                const res = NextResponse.json({ ok: true });
                res.cookies.set(PREVIEW_CLIENT_COOKIE, client.id, { path: '/', httpOnly: true, sameSite: 'lax', secure: true, maxAge: 3600 * 8 });
                return res;
            }
            case 'me': {
                const me = await getCurrentClient();
                return NextResponse.json({ signedIn: !!me });
            }
        }
        return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
    } catch (e) {
        console.error('[espace auth]', e);
        return NextResponse.json({ error: 'Un souci est survenu. Réessayez dans un instant.' }, { status: 500 });
    }
}
