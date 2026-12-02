import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { getCurrentStaff, requireOwner } from '@/lib/auth';
import { mailLive } from '@/lib/features';
import { isTestEnvironment } from '@/lib/testMode';
import { connectDemoAccount } from '@/lib/mail/outbox';
import { authUrl, oauthConfigured } from '@/lib/mail/gmail';
import { encryptionReady } from '@/lib/mail/crypto';

/** GET → off to Google's screen « Elisa Batch Cooking veut envoyer des e-mails en votre nom ». */
export async function GET(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    const back = (reason: string) => NextResponse.redirect(new URL(`/admin/emails?gmail=${reason}`, req.nextUrl.origin));
    if (!mailLive()) return back('paused');
    // Preview without the Google setup: a demo connection, to try everything
    if (isTestEnvironment() && !oauthConfigured()) {
        try {
            const staff = await getCurrentStaff();
            await connectDemoAccount('contactchefelisa@gmail.com', staff?.userId || null);
            return back('connected_demo');
        } catch (e) {
            return NextResponse.redirect(new URL(`/admin/emails?gmail=error&reason=${encodeURIComponent(e instanceof Error ? e.message : 'erreur')}`, req.nextUrl.origin));
        }
    }
    if (!oauthConfigured()) return back('not_configured');
    if (!encryptionReady()) return back('no_key');

    const state = randomBytes(24).toString('base64url');
    const res = NextResponse.redirect(authUrl(req.nextUrl.origin, state, req.nextUrl.searchParams.get('hint') || undefined));
    res.cookies.set('mail_oauth_state', state, { httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/api/admin/mail', maxAge: 600 });
    return res;
}
