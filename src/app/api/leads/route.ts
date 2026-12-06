import { NextRequest, NextResponse } from 'next/server';
import { bookingLive } from '@/lib/features';
import { createLead, leadFromSimulator } from '@/lib/db/booking';
import { newLeadEmail, sendEmail } from '@/lib/email';

/**
 * POST (public) — the price simulator's lead, saved in the app. The simulator still sends the same
 * payload to n8n (Google Sheet + e-mails) in parallel: this route never replaces it, and a failure
 * here never blocks the client.
 */
export async function POST(req: NextRequest) {
    // Booking paused on the live site: leads stay in n8n / the Google Sheet only for now
    if (!bookingLive()) return NextResponse.json({ success: true, paused: true });
    try {
        const text = await req.text();
        if (text.length > 30_000) return NextResponse.json({ error: 'Trop volumineux' }, { status: 413 });
        const body = JSON.parse(text);
        if (!body || typeof body !== 'object' || body.type !== 'simulator_lead') {
            return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
        }
        const fields = leadFromSimulator(body);
        if (!fields) return NextResponse.json({ error: 'Nom et e-mail ou téléphone requis' }, { status: 400 });
        const lead = await createLead(fields);

        // E-mail to Elisa (no-op until a sending service is configured)
        const owner = process.env.BOOKING_OWNER_EMAIL;
        if (owner) {
            const mail = newLeadEmail(lead, `${req.nextUrl.origin}/admin/leads?lead=${lead.id}`);
            await sendEmail({ to: owner, ...mail }).catch(() => undefined);
        }
        // The simulator sends the client straight to the date picker, and gives n8n the same link
        return NextResponse.json({ success: true, token: lead.token, bookingUrl: `${req.nextUrl.origin}/reserver/${lead.token}` });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('[leads] not saved:', message);
        // The reason is safe to show (no data): it tells what to fix, e.g. a migration to run
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
