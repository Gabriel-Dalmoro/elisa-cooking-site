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

/**
 * E-mails sent by the app (Gmail connection, outbox): ON on previews (with a demo Gmail when Google
 * isn't set up), « Bientôt » on the live site until the Google setup is done. MAIL_LIVE=1 to switch on.
 */
export function mailLive(): boolean {
    return isTestEnvironment() || process.env.MAIL_LIVE === '1';
}

export const MAIL_PAUSED_MESSAGE = 'L’envoi des e-mails depuis l’app arrive très bientôt.';

export function mailPausedResponse(): NextResponse | null {
    return mailLive() ? null : NextResponse.json({ error: MAIL_PAUSED_MESSAGE, paused: true }, { status: 403 });
}
