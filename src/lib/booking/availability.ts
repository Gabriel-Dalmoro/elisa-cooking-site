/**
 * Which slots a new client can book. Pure rules (no database), shared by the booking page, the
 * server check before holding a slot, and Elisa's « who is free » list when she confirms.
 *
 * Rules agreed with Gabriel (27 Nov 2026):
 * - two slots a day (Matin, Après-midi), one client per chef per slot;
 * - a slot is open when at least one chef works then, has no time off, no session and no held slot
 *   left for them (held slots aren't tied to a chef: each one takes one free chef);
 * - the client never sees which chef; Elisa assigns when she confirms.
 */

export type Slot = 'Matin' | 'Après-midi';
export const SLOTS: Slot[] = ['Matin', 'Après-midi'];

export interface TeamMember {
    id: string; // staff user id
    isOwner: boolean; // sessions with no chef (assigned_to null) are the owner's
}

export interface AvailabilityRow { staffId: string; weekday: number; timeSlot: Slot } // weekday 1 = Monday … 7 = Sunday
export interface TimeOffRow { staffId: string; date: string; timeSlot: Slot | null } // null = whole day
export interface BusySession { date: string; timeSlot: Slot; assignedTo: string | null }
export interface LiveHold { id: string; date: string; timeSlot: Slot }

export interface AvailabilityInput {
    team: TeamMember[];
    availability: AvailabilityRow[];
    timeOff: TimeOffRow[];
    sessions: BusySession[];
    holds: LiveHold[];
}

const toUtc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (iso: string, days: number) => new Date(toUtc(iso) + days * 86400000).toISOString().slice(0, 10);
/** 1 = Monday … 7 = Sunday */
export const weekdayOf = (iso: string) => ((new Date(toUtc(iso)).getUTCDay() + 6) % 7) + 1;

/**
 * The owner who « owns » sessions with no chef: the first owner who has set working slots
 * (an owner who doesn't cook, e.g. an admin account, is simply left out).
 */
function ownerChefId(input: AvailabilityInput): string | null {
    const working = new Set(input.availability.map(a => a.staffId));
    return input.team.find(t => t.isOwner && working.has(t.id))?.id || null;
}

/** Chefs free on that date and slot (working, not off, no session), before counting held slots. */
export function freeChefs(input: AvailabilityInput, date: string, slot: Slot): string[] {
    const weekday = weekdayOf(date);
    const owner = ownerChefId(input);
    return input.team
        .map(t => t.id)
        .filter(id => input.availability.some(a => a.staffId === id && a.weekday === weekday && a.timeSlot === slot))
        .filter(id => !input.timeOff.some(o => o.staffId === id && o.date === date && (o.timeSlot === null || o.timeSlot === slot)))
        .filter(id => !input.sessions.some(s => s.date === date && s.timeSlot === slot && (s.assignedTo === id || (s.assignedTo === null && id === owner))));
}

/** How many more clients can be booked on that date and slot. */
export function openCapacity(input: AvailabilityInput, date: string, slot: Slot, ignoreHoldId?: string): number {
    const holds = input.holds.filter(h => h.date === date && h.timeSlot === slot && h.id !== ignoreHoldId).length;
    return Math.max(0, freeChefs(input, date, slot).length - holds);
}

/** Dates of a booking: once, or the first date and the next ones every N weeks (checked ahead). */
export function occurrences(date: string, everyWeeks: 1 | 2 | 4 | null, count = RECURRING_CHECK): string[] {
    if (!everyWeeks) return [date];
    return Array.from({ length: count }, (_, i) => addDays(date, 7 * everyWeeks * i));
}

/** A recurring booking must be possible on its next few occurrences, not only the first. */
export const RECURRING_CHECK = 4;
/** No booking for today or tomorrow: the chef needs time to plan the shopping. */
export const MIN_DAYS_AHEAD = 2;
/** How far ahead the booking page shows slots. */
export const WEEKS_SHOWN = 5;

export function isBookable(input: AvailabilityInput, date: string, slot: Slot, everyWeeks: 1 | 2 | 4 | null, today: string, ignoreHoldId?: string): boolean {
    if (date < addDays(today, MIN_DAYS_AHEAD)) return false;
    return occurrences(date, everyWeeks).every(d => openCapacity(input, d, slot, ignoreHoldId) > 0);
}

export interface DaySlots { date: string; slots: Record<Slot, boolean> }

/** Every day from `from` for `days` days that has at least one open slot. */
export function bookableDays(input: AvailabilityInput, from: string, days: number, everyWeeks: 1 | 2 | 4 | null, today: string): DaySlots[] {
    const out: DaySlots[] = [];
    for (let i = 0; i < days; i++) {
        const date = addDays(from, i);
        const slots = { Matin: isBookable(input, date, 'Matin', everyWeeks, today), 'Après-midi': isBookable(input, date, 'Après-midi', everyWeeks, today) };
        if (slots.Matin || slots['Après-midi']) out.push({ date, slots });
    }
    return out;
}
