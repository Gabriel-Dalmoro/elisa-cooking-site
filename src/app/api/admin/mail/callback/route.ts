import { NextRequest, NextResponse } from 'next/server';
import { getCurrentStaff } from '@/lib/auth';
import { exchangeCode } from '@/lib/mail/gmail';
import { retryDue, saveMailAccount } from '@/lib/mail/outbox';
import { mailLive } from '@/lib/features';

/** GET ?code&state — Google sends Elisa back here after « Autoriser ». */
export async function GET(req: NextRequest) {
    const back = (q: string) => {
        const res = NextResponse.redirect(new URL(`/admin/emails?${q}`, req.nextUrl.origin));
        res.cookies.delete({ name: 'mail_oauth_state', path: '/api/admin/mail' });
        return res;
    };
    const staff = await getCurrentStaff();
    if (!staff || staff.role !== 'owner') return back('gmail=denied');
    if (!mailLive()) return back('gmail=paused');

    const p = req.nextUrl.searchParams;
    if (p.get('error')) return back('gmail=cancelled');
    const state = req.cookies.get('mail_oauth_state')?.value;
    if (!state || state !== p.get('state') || !p.get('code')) return back('gmail=expired');

    try {
        const { refreshToken, email, scope } = await exchangeCode(p.get('code')!, req.nextUrl.origin);
        await saveMailAccount({ email, refreshToken, scope, connectedBy: staff.userId });
        // E-mails that failed because Gmail wasn't connected leave now
        await retryDue({ includeAuthErrors: true }).catch(() => 0);
        return back('gmail=connected');
    } catch (e) {
        return back(`gmail=error&reason=${encodeURIComponent(e instanceof Error ? e.message : 'erreur')}`);
    }
}
