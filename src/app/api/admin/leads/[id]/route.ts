import { NextRequest, NextResponse } from 'next/server';
import { bookingPausedResponse } from '@/lib/features';
import { requireOwner } from '@/lib/auth';
import { assertLeadEditable, confirmHold, getLead, markHoldPaid, refuseHold, releaseHold, saveLeadNotes, setLeadLost, slotLabel } from '@/lib/db/booking';
import { acceptedEmail, RECURRING_LABEL, refusedEmail, sendBookingMail } from '@/lib/booking/emails';

/**
 * PATCH (Elisa only) { action, … }
 *   confirm { holdId, chefId, paid } (accept: client e-mailed, n8n takes over the invoice)
 *   refuse { holdId } (client e-mailed with the link to pick another date) · paid { holdId, paid } · release { holdId }
 *   lost · reopen · notes { notes }
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const { id } = await params;
        const lead = await getLead(id);
        if (!lead) return NextResponse.json({ error: 'Lead introuvable' }, { status: 404 });
        // Previews only act on test leads, the live site only on real ones
        assertLeadEditable(lead);
        const body = await req.json();
        const holdId = typeof body.holdId === 'string' ? body.holdId : '';
        switch (body.action) {
            case 'confirm':
                if (!holdId || typeof body.chefId !== 'string') return NextResponse.json({ error: 'Choisissez qui cuisine' }, { status: 400 });
            {
                const done = await confirmHold(holdId, { chefId: body.chefId, paid: body.paid === true });
                const first = done.lead.name.split(/\s+/)[0];
                await sendBookingMail({
                    kind: 'booking_accepted', relatedId: done.lead.id, to: done.lead.email,
                    ...acceptedEmail(first, slotLabel(done.hold.date, done.hold.timeSlot), done.hold.everyWeeks ? RECURRING_LABEL[done.hold.everyWeeks] : null, done.handover.done)
                });
                return NextResponse.json({ success: true, clientId: done.clientId, chefName: done.chefName, handover: done.handover });
            }
            case 'refuse':
            {
                if (!holdId) return NextResponse.json({ error: 'Demande introuvable' }, { status: 400 });
                const { lead: l, hold } = await refuseHold(holdId);
                await sendBookingMail({
                    kind: 'booking_refused', relatedId: l.id, to: l.email,
                    ...refusedEmail(l.name.split(/\s+/)[0], slotLabel(hold.date, hold.timeSlot), `${req.nextUrl.origin}/reserver/${l.token}`)
                });
                break;
            }
            case 'paid':
                await markHoldPaid(holdId, body.paid === true);
                break;
            case 'release':
                await releaseHold(holdId);
                break;
            case 'lost':
                await setLeadLost(lead.id, true);
                break;
            case 'reopen':
                await setLeadLost(lead.id, false);
                break;
            case 'notes':
                await saveLeadNotes(lead.id, typeof body.notes === 'string' ? body.notes : '');
                break;
            default:
                return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 400 });
    }
}
