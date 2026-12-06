import { NextRequest, NextResponse } from 'next/server';
import { getCurrentStaff, requireOwner } from '@/lib/auth';
import { oauthConfigured } from '@/lib/mail/gmail';
import { encryptionReady } from '@/lib/mail/crypto';
import { deliver, disconnectMailAccount, getMailAccount, listMessages, retryDue, sendMail } from '@/lib/mail/outbox';
import { isTestEnvironment } from '@/lib/testMode';
import { mailPausedResponse } from '@/lib/features';
import { brandTextEmail } from '@/lib/brand/email';

/**
 * E-mails (Elisa only).
 * GET → the connected Gmail, what's missing to connect it, and the latest e-mails (failed ones whose
 *       time has come are tried again first)
 * POST { action: 'test' } → a test e-mail from the account to itself
 * POST { action: 'retry', id } → tries one e-mail again now
 * POST { action: 'demo_fail' } → preview only: an e-mail that fails once (to try « Réessayer »)
 * DELETE → disconnects Gmail (and withdraws the app's access in Google)
 */
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET() {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        await retryDue().catch(() => 0);
        const [account, messages] = await Promise.all([getMailAccount(), listMessages()]);
        return NextResponse.json({
            account, messages, testMode: isTestEnvironment(),
            // Preview without Google: the demo connection stands in, so nothing is « missing »
            setup: { oauth: oauthConfigured(), key: encryptionReady(), demo: isTestEnvironment() && !oauthConfigured() }
        });
    } catch (e) {
        return err(e, 500);
    }
}

export async function POST(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    const paused = mailPausedResponse();
    if (paused) return paused;
    try {
        const body = await req.json();
        if (body.action === 'retry' && typeof body.id === 'string') {
            return NextResponse.json({ message: await deliver(body.id) });
        }
        if (body.action === 'demo_fail' && isTestEnvironment()) {
            const account = await getMailAccount();
            const message = await sendMail({
                kind: 'demo_fail', to: account?.email || 'client@exemple.fr', subject: 'E-mail d’essai qui échoue une fois',
                html: brandTextEmail('Aperçu : cet e-mail échoue au premier essai, puis passe avec « Réessayer ».', { kind: 'Essai' })
            });
            return NextResponse.json({ message });
        }
        if (body.action === 'test') {
            const account = await getMailAccount();
            if (!account) return err(new Error('Connectez Gmail d’abord.'));
            const staff = await getCurrentStaff();
            const message = await sendMail({
                kind: 'test', to: account.email, subject: 'Test : l’app envoie bien vos e-mails',
                html: brandTextEmail('Bonjour,\n\nCet e-mail a été envoyé par votre app, depuis votre Gmail. Tout fonctionne.', { kind: 'Test', title: 'Vos e-mails partent bien' }),
                createdBy: staff?.userId
            });
            return NextResponse.json({ message });
        }
        return err(new Error('Action inconnue'));
    } catch (e) {
        return err(e);
    }
}

export async function DELETE() {
    const denied = await requireOwner();
    if (denied) return denied;
    const paused = mailPausedResponse();
    if (paused) return paused;
    try {
        await disconnectMailAccount();
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
