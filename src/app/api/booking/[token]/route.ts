import { NextRequest, NextResponse } from 'next/server';
import { bookingLive, bookingPausedResponse } from '@/lib/features';
import { bookableDaysFor, EVERY_WEEKS, getLeadByToken, holdSlot, holdsForLeads, ownerEmail, releaseExpiredHolds, slotLabel, zoneFor, type LeadFrequency } from '@/lib/db/booking';
import { newRequestEmail, requestReceivedEmail, sendBookingMail } from '@/lib/booking/emails';
import { isTestEnvironment } from '@/lib/testMode';

/**
 * Public booking page data, reached only through a lead's private token.
 * GET ?every=once|weekly|biweekly|monthly → the lead (first name, formula), its held slot, open days
 * POST { date, timeSlot, frequency, avanceImmediate } → a request: the slot is held until Elisa answers (promised within 24 h)
 * The client never sees which chef: Elisa assigns when she confirms.
 */
type Params = { params: Promise<{ token: string }> };
const FREQS: LeadFrequency[] = ['once', 'weekly', 'biweekly', 'monthly'];

export async function GET(req: NextRequest, { params }: Params) {
    // Paused on the live site: the page shows « bientôt disponible », without looking the link up
    if (!bookingLive()) return NextResponse.json({ paused: true });
    try {
        const { token } = await params;
        const lead = await getLeadByToken(token);
        if (!lead) return NextResponse.json({ error: 'Lien introuvable' }, { status: 404 });
        await releaseExpiredHolds();
        const asked = req.nextUrl.searchParams.get('every') as LeadFrequency | null;
        const frequency = asked && FREQS.includes(asked) ? asked : lead.frequency;
        const [days, holds, zone] = await Promise.all([bookableDaysFor(EVERY_WEEKS[frequency]), holdsForLeads([lead.id]), zoneFor(lead)]);
        const current = holds.find(h => h.status === 'held' || h.status === 'confirmed') || null;
        return NextResponse.json({
            // On a preview: test leads can book; a real lead's page is shown read-only
            testMode: isTestEnvironment(),
            readOnly: isTestEnvironment() !== lead.isTest,
            lead: {
                firstName: lead.name.split(/\s+/)[0],
                frequency: lead.frequency,
                dishCount: lead.dishCount,
                personCount: lead.personCount,
                avanceImmediate: lead.avanceImmediate,
                status: lead.status
            },
            zone,
            hold: current ? { date: current.date, timeSlot: current.timeSlot, everyWeeks: current.everyWeeks, status: current.status, expiresAt: current.expiresAt, avanceImmediate: current.avanceImmediate } : null,
            frequency,
            days
        });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}

export async function POST(req: NextRequest, { params }: Params) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    try {
        const { token } = await params;
        const lead = await getLeadByToken(token);
        if (!lead) return NextResponse.json({ error: 'Lien introuvable' }, { status: 404 });
        const body = await req.json();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !['Matin', 'Après-midi'].includes(body.timeSlot) || !FREQS.includes(body.frequency) || typeof body.avanceImmediate !== 'boolean') {
            return NextResponse.json({ error: 'Choix invalide' }, { status: 400 });
        }
        const hold = await holdSlot(lead, { date: body.date, timeSlot: body.timeSlot, everyWeeks: EVERY_WEEKS[body.frequency as LeadFrequency], avanceImmediate: body.avanceImmediate });

        // E-mails: the client (« confirmed within 24 h »), and Elisa (to accept or refuse)
        const slot = slotLabel(hold.date, hold.timeSlot);
        const zone = await zoneFor(lead);
        await sendBookingMail({ kind: 'booking_request', relatedId: lead.id, to: await ownerEmail(), replyTo: lead.email || undefined, ...newRequestEmail(lead, slot, zone, `${req.nextUrl.origin}/admin/leads?lead=${lead.id}`) });
        await sendBookingMail({ kind: 'booking_received', relatedId: lead.id, to: lead.email, ...requestReceivedEmail(lead.name.split(/\s+/)[0], slot, zone, hold.avanceImmediate) });

        return NextResponse.json({ success: true, hold: { date: hold.date, timeSlot: hold.timeSlot, everyWeeks: hold.everyWeeks, status: hold.status, expiresAt: hold.expiresAt, avanceImmediate: hold.avanceImmediate }, zone });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 409 });
    }
}
