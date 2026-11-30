import { NextResponse } from 'next/server';
import { isTestEnvironment } from './testMode';

/**
 * Features that are built but not switched on for real clients yet.
 *
 * Booking (booking page, Demandes, Disponibilités): ON on previews (test mode, to try everything),
 * PAUSED on the live site until n8n is safely switched off. While paused, the pages stay visible
 * in the admin but greyed out (« bientôt disponible »), nothing is saved and no booking is possible.
 * To switch it on for real: set BOOKING_LIVE=1 in Vercel (Production), then redeploy. No code change.
 */
export function bookingLive(): boolean {
    return isTestEnvironment() || process.env.BOOKING_LIVE === '1';
}

export const BOOKING_PAUSED_MESSAGE = 'La réservation en ligne arrive très bientôt.';

/** For API routes: a ready answer when booking is paused, else null. */
export function bookingPausedResponse(): NextResponse | null {
    return bookingLive() ? null : NextResponse.json({ error: BOOKING_PAUSED_MESSAGE, paused: true }, { status: 403 });
}
