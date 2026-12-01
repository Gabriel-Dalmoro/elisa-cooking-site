import { isTestEnvironment } from '../testMode';

/**
 * Sends the refund e-mail from Elisa's Gmail, through n8n (same as the menu-choice e-mails):
 * the app posts the e-mail and the PDF to N8N_REFUND_WEBHOOK_URL; the n8n workflow turns the PDF
 * back into a file and sends it with its Gmail node. Never on a preview (test mode).
 */
export function refundSendConfigured(): boolean {
    return Boolean(process.env.N8N_REFUND_WEBHOOK_URL);
}

export async function sendRefundEmail(input: {
    to: string; replyTo: string; subject: string; html: string; text: string; fileName: string; pdf: Uint8Array;
}): Promise<{ sent: boolean; reason?: string }> {
    if (isTestEnvironment()) return { sent: false, reason: 'test_mode' };
    const url = process.env.N8N_REFUND_WEBHOOK_URL;
    if (!url) return { sent: false, reason: 'not_configured' };
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'grocery_refund', to: input.to, replyTo: input.replyTo, subject: input.subject,
                html: input.html, text: input.text, fileName: input.fileName,
                pdfBase64: Buffer.from(input.pdf).toString('base64')
            }),
            signal: AbortSignal.timeout(20000)
        });
        return res.ok ? { sent: true } : { sent: false, reason: `n8n a répondu ${res.status}` };
    } catch (e) {
        return { sent: false, reason: e instanceof Error ? e.message : 'erreur réseau' };
    }
}
