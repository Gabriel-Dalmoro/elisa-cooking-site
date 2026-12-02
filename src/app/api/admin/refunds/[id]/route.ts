import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { deleteRefund, getReceipt, getRefund, getRefundSettings, missingSettings, setRefundStatus } from '@/lib/db/refunds';
import { buildRefundPdf, refundFileName } from '@/lib/refunds/pdf';
import { defaultRefundMessage, refundHtml, refundSubject } from '@/lib/refunds/email';
import { getCurrentStaff } from '@/lib/auth';
import { sendMail } from '@/lib/mail/outbox';
import { mailPausedResponse } from '@/lib/features';

/**
 * One refund (Elisa only).
 * GET → the e-mail as it will be sent (subject, message)
 * POST { action: 'send', to, subject, message } → sends it with the PDF from her Gmail (the app's outbox)
 * PATCH { status: 'draft' | 'sent' | 'paid' } → e.g. « Payé » when the transfer arrives
 * DELETE → removes it (and the receipt photo)
 */
type Params = { params: Promise<{ id: string }> };
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(_req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    const refund = await getRefund((await params).id).catch(() => null);
    if (!refund) return err(new Error('Remboursement introuvable'), 404);
    const settings = await getRefundSettings();
    return NextResponse.json({ refund, to: refund.clientEmail, subject: refundSubject(refund), message: defaultRefundMessage(refund, settings) });
}

export async function POST(req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        const body = await req.json();
        if (body.action !== 'send') return err(new Error('Action inconnue'));
        const paused = mailPausedResponse();
        if (paused) return paused;
        const to = typeof body.to === 'string' ? body.to.trim() : '';
        if (!EMAIL.test(to)) return err(new Error('Adresse e-mail du client invalide'));
        const settings = await getRefundSettings();
        const missing = missingSettings(settings);
        if (missing.length) return err(new Error(`Il manque ${missing.join(' et ')} (Vos coordonnées).`));

        const message = typeof body.message === 'string' && body.message.trim() ? body.message.slice(0, 5000) : defaultRefundMessage(refund, settings);
        const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.slice(0, 200) : refundSubject(refund);
        const pdf = await buildRefundPdf(refund, settings, await getReceipt(refund));
        const staff = await getCurrentStaff();
        // Saved in the outbox, then sent; once it has left, the refund becomes « envoyé » by itself
        const mail = await sendMail({
            kind: 'grocery_refund', relatedId: refund.id, to, toName: refund.clientName, replyTo: settings.contactEmail || undefined,
            subject, text: message, html: refundHtml(message),
            attachments: [{ fileName: refundFileName(refund), mimeType: 'application/pdf', content: pdf }],
            createdBy: staff?.userId
        });
        if (mail.status === 'failed') {
            return err(new Error(`E-mail non envoyé : ${mail.lastError}${mail.nextAttemptAt ? ' Il sera réessayé automatiquement.' : ''}`), 502);
        }
        return NextResponse.json({ success: true, test: mail.status === 'test' });
    } catch (e) {
        return err(e);
    }
}

export async function PATCH(req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        const { status } = await req.json();
        if (!['draft', 'sent', 'paid'].includes(status)) return err(new Error('Statut invalide'));
        await setRefundStatus(refund.id, status);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        await deleteRefund(refund);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
