import { NextRequest, NextResponse } from 'next/server';
import { bookingLive, bookingPausedResponse } from '@/lib/features';
import { bookableDaysFor, EVERY_WEEKS, getLeadByToken, holdSlot, holdsForLeads, releaseExpiredHolds, type LeadFrequency } from '@/lib/db/booking';
import { sendEmail, slotHeldClientEmail, slotHeldEmail } from '@/lib/email';
import { isTestEnvironment } from '@/lib/testMode';

/**
 * Public booking page data, reached only through a lead's private token.
 * GET ?every=once|weekly|biweekly|monthly → the lead (first name, formula), its held slot, open days
 * POST { date, timeSlot, frequency, avanceImmediate } → holds that slot 24 h
 * The client never sees which chef: Elisa assigns when she confirms.
 */
type Params = { params: Promise<{ token: string }> };
const FREQS: LeadFrequency[] = ['once', 'weekly', 'biweekly', 'monthly'];
const frDate = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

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
        const [days, holds] = await Promise.all([bookableDaysFor(EVERY_WEEKS[frequency]), holdsForLeads([lead.id])]);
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

        // E-mails (no-op until a sending service is configured)
        const slot = `${frDate(hold.date)} (${hold.timeSlot.toLowerCase()})`;
        const owner = process.env.BOOKING_OWNER_EMAIL;
        if (owner) await sendEmail({ to: owner, ...slotHeldEmail(lead, slot, `${req.nextUrl.origin}/admin/leads?lead=${lead.id}`) }).catch(() => undefined);
        if (lead.email) await sendEmail({ to: lead.email, ...slotHeldClientEmail(lead.name.split(/\s+/)[0], slot, hold.avanceImmediate) }).catch(() => undefined);

        return NextResponse.json({ success: true, hold: { date: hold.date, timeSlot: hold.timeSlot, everyWeeks: hold.everyWeeks, status: hold.status, expiresAt: hold.expiresAt, avanceImmediate: hold.avanceImmediate } });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 409 });
    }
}
