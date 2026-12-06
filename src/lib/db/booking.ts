import { randomBytes } from 'crypto';
import { getSupabaseAdmin } from '../supabase/admin';
import { listStaff } from './staff';
import { createAppSession, listSessions } from './sessions';
import { addDaysIso, createSeries, ensureSeriesSessions } from './series';
import { createClient, listClients } from './clients';
import { getParisDateTimeInfo } from '../dateUtils';
import { isTestEnvironment } from '../testMode';
import { deleteClient } from './clients';
import {
    addDays, bookableDays, freeChefs, isBookable, occurrences, RECURRING_CHECK, WEEKS_SHOWN,
    type AvailabilityInput, type AvailabilityRow, type LiveHold, type Slot, type TimeOffRow
} from '../booking/availability';
import type { ClientProfile } from '../types/cooking-ops';
import { calculateDistance } from '../geoUtils';
import { createBookingHandoverEvent, listCalendarBusy } from '../googleCalendar';

/**
 * Booking in the app (migration 012): leads from the price simulator, each chef's working slots
 * and time off, and slots held 24 h by a lead until Elisa confirms them.
 * Server only (service role). Public routes only ever reach a lead through its private token.
 */

export const BUSINESS_ID = '00000000-0000-0000-0000-000000000001';
/** Elisa answers within 24 h (promised to the client). The slot stays held until she does, or until the day. */
export const ANSWER_HOURS = 24;

const db = () => getSupabaseAdmin();
const isMissing = (e: { code?: string; message?: string }) =>
    e.code === '42P01' || e.code === 'PGRST205' || /(leads|booking_holds|chef_availability|chef_time_off|businesses)/.test(e.message || '') && /exist|schema cache/i.test(e.message || '');
function fail(what: string, error: { code?: string; message?: string }): never {
    throw new Error(isMissing(error) ? 'La réservation n’est pas encore activée (migration 012 à lancer dans Supabase).' : `${what} : ${error.message}`);
}

export const todayParis = () => getParisDateTimeInfo(new Date()).isoDate;

// ---------------------------------------------------------------- leads

export type LeadStatus = 'new' | 'slot_held' | 'confirmed' | 'expired' | 'lost';
export type LeadFrequency = 'once' | 'weekly' | 'biweekly' | 'monthly';
export const EVERY_WEEKS: Record<LeadFrequency, 1 | 2 | 4 | null> = { once: null, weekly: 1, biweekly: 2, monthly: 4 };

export interface Lead {
    id: string;
    token: string;
    status: LeadStatus;
    name: string;
    email: string;
    phone: string;
    address: string;
    distanceKm: number | null;
    dishCount: number | null;
    personCount: number | null;
    isSubscribed: boolean;
    frequency: LeadFrequency;
    frequencyLabel: string;
    priceClient: string;
    priceBilled: string;
    urssafShare: string;
    avanceImmediate: boolean | null;
    promo: string;
    giftCardCode: string;
    message: string;
    clientId: string | null;
    notes: string;
    lat: number | null;   // the client's address, from the simulator's address search
    lon: number | null;
    isTest: boolean; // created from a preview (test data)
    statusChangedAt: string;
    createdAt: string;
}

export interface BookingHold {
    id: string;
    leadId: string;
    date: string;
    timeSlot: Slot;
    everyWeeks: 1 | 2 | 4 | null;
    avanceImmediate: boolean;
    status: 'held' | 'confirmed' | 'released';
    refusedAt: string | null;
    gcalEventId: string | null;
    expiresAt: string;
    paidAt: string | null;
    confirmedAt: string | null;
    createdAt: string;
}

 
const rowToLead = (r: any): Lead => ({
    id: r.id, token: r.token, status: r.status, name: r.name, email: r.email || '', phone: r.phone || '', address: r.address || '',
    distanceKm: r.distance_km == null ? null : Number(r.distance_km), dishCount: r.dish_count, personCount: r.person_count,
    isSubscribed: !!r.is_subscribed, frequency: r.frequency, frequencyLabel: r.frequency_label || '',
    priceClient: r.price_client || '', priceBilled: r.price_billed || '', urssafShare: r.urssaf_share || '',
    avanceImmediate: r.avance_immediate, promo: r.promo || '', giftCardCode: r.gift_card_code || '', message: r.message || '',
    clientId: r.client_id, notes: r.notes || '', lat: r.lat ?? null, lon: r.lon ?? null, isTest: !!r.is_test, statusChangedAt: r.status_changed_at, createdAt: r.created_at
});
const rowToHold = (r: any): BookingHold => ({
    id: r.id, leadId: r.lead_id, date: r.date, timeSlot: r.time_slot, everyWeeks: r.every_weeks ?? null,
    avanceImmediate: !!r.avance_immediate, status: r.status, refusedAt: r.refused_at ?? null, gcalEventId: r.gcal_event_id ?? null, expiresAt: r.expires_at, paidAt: r.paid_at,
    confirmedAt: r.confirmed_at, createdAt: r.created_at
});
 

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown) => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : null; };
const int = (v: unknown, max: number) => { const n = num(v); return n != null && Number.isInteger(n) && n >= 1 && n <= max ? n : null; };

/** The simulator's payload (the same one n8n receives) → a lead. Returns null when unusable. */
export function leadFromSimulator(body: Record<string, unknown>) {
    const name = str(body.client_name, 120);
    const email = str(body.client_email, 200).toLowerCase();
    const phone = str(body.client_phone, 40);
    if (!name || (!email && !phone)) return null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    const key = str(body.frequency_key, 20);
    const frequency: LeadFrequency = key === 'weekly' || key === 'biweekly' || key === 'monthly' ? key : 'once';
    return {
        name, email: email || null, phone: phone || null,
        address: str(body.client_address, 300) || null,
        distance_km: (() => { const d = num(body.service_distance); return d != null && d >= 0 && d < 1000 ? Math.round(d * 100) / 100 : null; })(),
        dish_count: int(body.meals_count, 20),
        person_count: int(body.people_count, 20),
        is_subscribed: body.is_subscribed === true,
        frequency,
        frequency_label: str(body.frequency_label, 80) || null,
        price_client: str(body.total_price, 40) || null,
        price_billed: str(body.billed_total, 40) || null,
        urssaf_share: str(body.urssaf_share, 40) || null,
        avance_immediate: typeof body.avance_immediate === 'boolean' ? body.avance_immediate : null,
        promo: str(body.promo_applied, 120) || null,
        gift_card_code: str(body.gift_card_code, 40) || null,
        message: str(body.custom_message, 2000) || null,
        ...(() => {
            const lat = num(body.client_lat), lon = num(body.client_lon);
            return lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {};
        })(),
        consents: { ingredients: body.ingredient_consent === 'Validé', terms: body.terms_consent === 'Validé' },
        // The menu HTML is large and only useful for the n8n e-mail: not kept
        raw: Object.fromEntries(Object.entries(body).filter(([k]) => k !== 'weekly_menu_html').map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 4000) : v]))
    };
}

export async function createLead(fields: NonNullable<ReturnType<typeof leadFromSimulator>>): Promise<Lead> {
    const { data, error } = await db().from('leads')
        .insert({ ...fields, business_id: BUSINESS_ID, token: randomBytes(18).toString('base64url'), is_test: isTestEnvironment() })
        .select('*').single();
    if (error && /\b(lat|lon)\b/.test(error.message || '') && ('lat' in fields)) {
        const { lat: _lat, lon: _lon, ...rest } = fields as typeof fields & { lat?: number; lon?: number };
        void _lat; void _lon;
        return createLead(rest as typeof fields);
    }
    if (error && /is_test/.test(error.message || '')) {
        throw new Error('La base date d’avant le mode test : relancez la migration 012 dans Supabase (elle ajoute la colonne is_test).');
    }
    if (error) fail('Enregistrement du lead impossible', error);
    return rowToLead(data);
}

export async function getLeadByToken(token: string): Promise<Lead | null> {
    if (!/^[\w-]{16,64}$/.test(token)) return null;
    const { data, error } = await db().from('leads').select('*').eq('token', token).maybeSingle();
    if (error) fail('Lecture du lead impossible', error);
    return data ? rowToLead(data) : null;
}

export async function getLead(id: string): Promise<Lead | null> {
    const { data, error } = await db().from('leads').select('*').eq('id', id).maybeSingle();
    if (error) fail('Lecture du lead impossible', error);
    return data ? rowToLead(data) : null;
}

async function setLeadStatus(id: string, status: LeadStatus, extra: Record<string, unknown> = {}) {
    const now = new Date().toISOString();
    const { error } = await db().from('leads').update({ status, status_changed_at: now, updated_at: now, ...extra }).eq('id', id);
    if (error) fail('Mise à jour du lead impossible', error);
}

// ---------------------------------------------------------------- holds

/** Held slots past their 24 h are released, and their lead marked expired (lazy: runs on reads). */
export async function releaseExpiredHolds(): Promise<void> {
    const now = new Date().toISOString();
    const { data, error } = await db().from('booking_holds').update({ status: 'released', released_at: now })
        .eq('status', 'held').lt('expires_at', now).select('lead_id');
    if (error) { if (isMissing(error)) return; fail('Libération des créneaux expirés impossible', error); }
    const leadIds = [...new Set((data || []).map((r: { lead_id: string }) => r.lead_id))];
    if (leadIds.length > 0) {
        await db().from('leads').update({ status: 'expired', status_changed_at: now, updated_at: now }).in('id', leadIds).eq('status', 'slot_held');
    }
}

async function liveHolds(): Promise<(LiveHold & { leadId: string })[]> {
    const { data, error } = await db().from('booking_holds').select('id, lead_id, date, time_slot')
        .eq('status', 'held').gt('expires_at', new Date().toISOString());
    if (error) fail('Lecture des créneaux réservés impossible', error);
    return (data || []).map((r: { id: string; lead_id: string; date: string; time_slot: Slot }) => ({ id: r.id, leadId: r.lead_id, date: r.date, timeSlot: r.time_slot }));
}

export async function holdsForLeads(leadIds: string[]): Promise<BookingHold[]> {
    if (leadIds.length === 0) return [];
    const { data, error } = await db().from('booking_holds').select('*').in('lead_id', leadIds).order('created_at', { ascending: false });
    if (error) fail('Lecture des créneaux réservés impossible', error);
    return (data || []).map(rowToHold);
}

// ---------------------------------------------------------------- availability

export async function listAvailability(): Promise<AvailabilityRow[]> {
    const { data, error } = await db().from('chef_availability').select('staff_id, weekday, time_slot').eq('business_id', BUSINESS_ID);
    if (error) fail('Lecture des disponibilités impossible', error);
    return (data || []).map((r: { staff_id: string; weekday: number; time_slot: Slot }) => ({ staffId: r.staff_id, weekday: r.weekday, timeSlot: r.time_slot }));
}

/** Replaces one person's weekly working slots. */
export async function setAvailability(staffId: string, rows: { weekday: number; timeSlot: Slot }[]): Promise<void> {
    const clean = rows.filter(r => Number.isInteger(r.weekday) && r.weekday >= 1 && r.weekday <= 7 && (r.timeSlot === 'Matin' || r.timeSlot === 'Après-midi'));
    const { error: delError } = await db().from('chef_availability').delete().eq('staff_id', staffId);
    if (delError) fail('Mise à jour des disponibilités impossible', delError);
    if (clean.length === 0) return;
    const { error } = await db().from('chef_availability').insert(clean.map(r => ({ business_id: BUSINESS_ID, staff_id: staffId, weekday: r.weekday, time_slot: r.timeSlot })));
    if (error) fail('Mise à jour des disponibilités impossible', error);
}

export interface TimeOff extends TimeOffRow { id: string; note: string }

export async function listTimeOff(fromIso: string, toIso: string): Promise<TimeOff[]> {
    const { data, error } = await db().from('chef_time_off').select('*').gte('date', fromIso).lte('date', toIso).order('date');
    if (error) fail('Lecture des absences impossible', error);
    return (data || []).map((r: { id: string; staff_id: string; date: string; time_slot: Slot | null; note: string | null }) => ({ id: r.id, staffId: r.staff_id, date: r.date, timeSlot: r.time_slot, note: r.note || '' }));
}

export async function addTimeOff(staffId: string, fromIso: string, toIso: string, timeSlot: Slot | null, note: string): Promise<void> {
    const days: string[] = [];
    for (let d = fromIso; d <= toIso && days.length < 92; d = addDays(d, 1)) days.push(d);
    if (days.length === 0) throw new Error('Dates invalides');
    const { error } = await db().from('chef_time_off').insert(days.map(date => ({ business_id: BUSINESS_ID, staff_id: staffId, date, time_slot: timeSlot, note: note.slice(0, 200) || null })));
    if (error) fail('Ajout de l’absence impossible', error);
}

export async function removeTimeOff(id: string, staffId?: string): Promise<void> {
    let q = db().from('chef_time_off').delete().eq('id', id);
    if (staffId) q = q.eq('staff_id', staffId);
    const { error } = await q;
    if (error) fail('Suppression de l’absence impossible', error);
}

/** Everything the availability rules need, for dates from `from` to `to`. */
export async function loadAvailabilityInput(from: string, to: string): Promise<AvailabilityInput & { holdLeads: Map<string, string> }> {
    await releaseExpiredHolds();
    const calendarTo = addDays(from, WEEKS_SHOWN * 7 + 7) < to ? addDays(from, WEEKS_SHOWN * 7 + 7) : to;
    const [staff, availability, timeOff, sessions, holds, busy] = await Promise.all([
        listStaff(), listAvailability(), listTimeOff(from, to), listSessions(from, to), liveHolds(), listCalendarBusy(from, calendarTo)
    ]);
    // Elisa's own appointments in her Google Calendar: busy for her (not the app's sessions, counted already)
    const working = new Set(availability.map(a => a.staffId));
    const owner = staff.find(s => s.active && s.role === 'owner' && working.has(s.userId));
    const known = new Set(sessions.map(s => s.gcalEventId).filter(Boolean));
    const calendarOff: TimeOffRow[] = owner && busy ? busy.filter(b => !known.has(b.eventId)).map(b => ({ staffId: owner.userId, date: b.date, timeSlot: b.timeSlot })) : [];
    return {
        team: staff.filter(s => s.active).map(s => ({ id: s.userId, isOwner: s.role === 'owner' })),
        availability,
        timeOff: [...timeOff, ...calendarOff],
        sessions: sessions.map(s => ({ date: s.dateIso, timeSlot: s.timeSlot, assignedTo: s.assignedTo ?? null })),
        holds,
        holdLeads: new Map(holds.map(h => [h.id, h.leadId]))
    };
}

/** The booking page: open days for this lead's rhythm, over the next weeks. */
export async function bookableDaysFor(everyWeeks: 1 | 2 | 4 | null) {
    const today = todayParis();
    const days = WEEKS_SHOWN * 7;
    const input = await loadAvailabilityInput(today, addDays(today, days + 7 * 4 * RECURRING_CHECK));
    return bookableDays(input, today, days, everyWeeks, today);
}

/**
 * The lead picks a slot: checked again (someone may have just taken it), then held 24 h.
 * A lead has one held slot at most: a new choice replaces the previous one.
 */
export async function holdSlot(lead: Lead, input: { date: string; timeSlot: Slot; everyWeeks: 1 | 2 | 4 | null; avanceImmediate: boolean }): Promise<BookingHold> {
    assertLeadEditable(lead);
    if (lead.status === 'confirmed') throw new Error('Votre réservation est déjà confirmée.');
    const today = todayParis();
    const avail = await loadAvailabilityInput(today, addDays(input.date, 7 * 4 * RECURRING_CHECK));
    const mine = [...avail.holdLeads.entries()].filter(([, leadId]) => leadId === lead.id).map(([id]) => id);
    // The lead's own current hold doesn't count against the new choice
    const withoutMine = { ...avail, holds: avail.holds.filter(h => !mine.includes(h.id)) };
    if (!isBookable(withoutMine, input.date, input.timeSlot, input.everyWeeks, today)) {
        throw new Error('Ce créneau vient d’être pris. Choisissez-en un autre.');
    }
    const now = new Date();
    if (mine.length > 0) {
        await db().from('booking_holds').update({ status: 'released', released_at: now.toISOString() }).in('id', mine);
    }
    const { data, error } = await db().from('booking_holds').insert({
        business_id: BUSINESS_ID,
        lead_id: lead.id,
        date: input.date,
        time_slot: input.timeSlot,
        every_weeks: input.everyWeeks,
        avance_immediate: input.avanceImmediate,
        expires_at: `${input.date}T00:00:00Z`
    }).select('*').single();
    if (error) fail('Réservation du créneau impossible', error);
    await setLeadStatus(lead.id, 'slot_held', { avance_immediate: input.avanceImmediate });
    return rowToHold(data);
}

// ---------------------------------------------------------------- Elisa's actions

export interface ChefDistance { km: number | null; maxKm: number | null; tooFar: boolean }
export interface LeadWithHold { lead: Lead; hold: BookingHold | null; freeChefIds: string[]; distances: Record<string, ChefDistance> }

/** The Leads page: every lead, newest first, with its current (or last) held slot. */
export async function listLeadsWithHolds(): Promise<LeadWithHold[]> {
    await releaseExpiredHolds();
    let query = db().from('leads').select('*').eq('business_id', BUSINESS_ID);
    if (!isTestEnvironment()) query = query.eq('is_test', false);
    const { data, error } = await query.order('created_at', { ascending: false }).limit(300);
    if (error) fail('Lecture des leads impossible', error);
    const leads = (data || []).map(rowToLead);
    const [holds, zones] = await Promise.all([holdsForLeads(leads.map(l => l.id)), getZones().catch(() => null)]);
    const latest = new Map<string, BookingHold>();
    for (const h of holds) if (!latest.has(h.leadId)) latest.set(h.leadId, h);

    // Who could cook each held slot (for « Confirmer » → « Cuisiné par »)
    const held = [...latest.values()].filter(h => h.status === 'held');
    let input: AvailabilityInput | null = null;
    if (held.length > 0) {
        const from = held.reduce((m, h) => (h.date < m ? h.date : m), held[0].date);
        const to = held.reduce((m, h) => (h.date > m ? h.date : m), held[0].date);
        input = await loadAvailabilityInput(from, addDays(to, 7 * 4 * RECURRING_CHECK));
    }
    return leads.map(lead => {
        const hold = latest.get(lead.id) || null;
        const freeChefIds = hold && hold.status === 'held' && input
            ? freeChefs(input, hold.date, hold.timeSlot).filter(id => occurrences(hold.date, hold.everyWeeks).every(d => freeChefs(input!, d, hold.timeSlot).includes(id)))
            : [];
        return { lead, hold, freeChefIds, distances: chefDistances(lead, zones) };
    });
}

export async function markHoldPaid(holdId: string, paid: boolean): Promise<void> {
    const { error } = await db().from('booking_holds').update({ paid_at: paid ? new Date().toISOString() : null }).eq('id', holdId);
    if (error) fail('Mise à jour impossible', error);
}

export async function releaseHold(holdId: string): Promise<void> {
    const { data, error } = await db().from('booking_holds').update({ status: 'released', released_at: new Date().toISOString() })
        .eq('id', holdId).eq('status', 'held').select('lead_id').maybeSingle();
    if (error) fail('Libération du créneau impossible', error);
    if (data) await setLeadStatus((data as { lead_id: string }).lead_id, 'new');
}

export async function setLeadLost(leadId: string, lost: boolean): Promise<void> {
    await setLeadStatus(leadId, lost ? 'lost' : 'new');
}

export async function saveLeadNotes(leadId: string, notes: string): Promise<void> {
    const { error } = await db().from('leads').update({ notes: notes.slice(0, 2000), updated_at: new Date().toISOString() }).eq('id', leadId);
    if (error) fail('Enregistrement impossible', error);
}

/** The lead's client file: the one already linked, else one with the same e-mail or phone, else a new one. */
async function clientForLead(lead: Lead, chefId: string | null): Promise<ClientProfile> {
    if (lead.isTest) {
        return createClient({
            name: `${TEST_PREFIX}${lead.name}`, phone: lead.phone, email: lead.email, address: lead.address,
            defaultDishCount: lead.dishCount || 4, personCount: lead.personCount || 2, allergies: [], chefId
        });
    }
    if (lead.clientId) {
        const linked = (await listClients()).find(c => c.id === lead.clientId);
        if (linked) return linked;
    }
    const digits = (p: string) => p.replace(/\D/g, '').slice(-9);
    const clients = await listClients();
    const same = clients.find(c => (lead.email && c.email?.trim().toLowerCase() === lead.email) || (lead.phone && digits(c.phone || '') === digits(lead.phone) && digits(lead.phone).length === 9));
    if (same) return same;
    return createClient({
        name: lead.name,
        phone: lead.phone,
        email: lead.email,
        address: lead.address,
        defaultDishCount: lead.dishCount || 4,
        personCount: lead.personCount || 2,
        allergies: [],
        chefId
    });
}

/**
 * Elisa confirms a held slot and picks who cooks it (only someone free then, every week for a
 * recurring booking). The client file is found or created, the session (or the series) is planned,
 * and the lead becomes « confirmé ».
 */
export async function confirmHold(holdId: string, input: { chefId: string; paid: boolean }) {
    await releaseExpiredHolds();
    const { data, error } = await db().from('booking_holds').select('*').eq('id', holdId).maybeSingle();
    if (error) fail('Lecture du créneau impossible', error);
    if (!data) throw new Error('Créneau introuvable');
    const hold = rowToHold(data);
    if (hold.status !== 'held') throw new Error(hold.status === 'confirmed' ? 'Déjà confirmé.' : 'Ce créneau a expiré ou a été libéré. Le client doit en choisir un autre.');
    const lead = await getLead(hold.leadId);
    if (!lead) throw new Error('Lead introuvable');

    const avail = await loadAvailabilityInput(hold.date, addDays(hold.date, 7 * 4 * RECURRING_CHECK));
    const ok = occurrences(hold.date, hold.everyWeeks).every(d => freeChefs(avail, d, hold.timeSlot).includes(input.chefId));
    if (!ok) throw new Error('Cette personne n’est plus libre à ce créneau (ou certaines semaines). Choisissez quelqu’un d’autre.');

    const staff = await listStaff();
    const chef = staff.find(s => s.userId === input.chefId && s.active);
    if (!chef) throw new Error('Chef introuvable');
    // Sessions « cooked by Elisa » have no chef (assigned_to null), like everywhere else in the app
    const assignedTo = chef.role === 'owner' ? null : chef.userId;

    const client = await clientForLead(lead, assignedTo);
    if (hold.everyWeeks) {
        await createSeries({ clientId: client.id, assignedTo, timeSlot: hold.timeSlot, everyWeeks: hold.everyWeeks, startDate: hold.date, endDate: null });
        await ensureSeriesSessions(addDaysIso(hold.date, 7 * 8), [client]);
    } else {
        await createAppSession({
            clientId: client.id, displayName: client.name, dateIso: hold.date, timeSlot: hold.timeSlot,
            dishCount: client.defaultDishCount, personCount: client.personCount, assignedTo
        });
    }
    const now = new Date().toISOString();
    const { error: holdError } = await db().from('booking_holds')
        .update({ status: 'confirmed', confirmed_at: now, ...(input.paid ? { paid_at: hold.paidAt || now } : {}) }).eq('id', hold.id);
    if (holdError) fail('Confirmation impossible', holdError);
    await setLeadStatus(lead.id, 'confirmed', { client_id: client.id });

    // Hand-over to n8n (Abby invoice, payment e-mail, reminder), as when Google's booking page was used
    let handover: { done: boolean; error?: string } = { done: false };
    if (n8nBridgeOn() && !lead.isTest) {
        const details = [
            lead.dishCount && `${lead.dishCount} recettes`, lead.personCount && `${lead.personCount} pers.`, lead.frequencyLabel,
            lead.phone && `Tél. ${lead.phone}`, lead.address, `Réservé depuis le site · cuisiné par ${chef.displayName}`
        ].filter(Boolean).join('\n');
        const event = await createBookingHandoverEvent({ clientName: lead.name, clientEmail: lead.email, dateIso: hold.date, timeSlot: hold.timeSlot, details });
        handover = { done: event.success, error: event.error };
        if (event.eventId) {
            await db().from('booking_holds').update({ gcal_event_id: event.eventId }).eq('id', hold.id);
            // The planning's calendar sync must find this session, not add a second one
            await db().from('cooking_sessions').update({ gcal_event_id: event.eventId })
                .eq('client_id', client.id).eq('date', hold.date).eq('time_slot', hold.timeSlot).is('gcal_event_id', null);
        }
    }
    return { clientId: client.id, lead, hold, chefName: chef.displayName, handover };
}

/** n8n's booking workflow takes over after Elisa accepts (invoice…). N8N_BOOKING_BRIDGE=0 to stop. */
export const n8nBridgeOn = () => process.env.N8N_BOOKING_BRIDGE !== '0';

/** Elisa refuses a request: the slot is freed and the client can pick another date with the same link. */
export async function refuseHold(holdId: string): Promise<{ lead: Lead; hold: BookingHold }> {
    const { data, error } = await db().from('booking_holds').select('*').eq('id', holdId).maybeSingle();
    if (error) fail('Lecture du créneau impossible', error);
    if (!data) throw new Error('Créneau introuvable');
    const hold = rowToHold(data);
    if (hold.status !== 'held') throw new Error('Cette demande n’est plus en attente.');
    const lead = await getLead(hold.leadId);
    if (!lead) throw new Error('Lead introuvable');
    assertLeadEditable(lead);
    const now = new Date().toISOString();
    const { error: upError } = await db().from('booking_holds').update({ status: 'released', released_at: now, refused_at: now }).eq('id', holdId);
    if (upError && /refused_at/.test(upError.message || '')) {
        await db().from('booking_holds').update({ status: 'released', released_at: now }).eq('id', holdId);
    } else if (upError) fail('Refus impossible', upError);
    await setLeadStatus(lead.id, 'new');
    return { lead, hold };
}

/** Requests waiting for Elisa's answer (for « À faire »). */
export async function pendingRequests(): Promise<{ leadId: string; name: string; date: string; timeSlot: string; heldAt: string }[]> {
    await releaseExpiredHolds();
    const { data, error } = await db().from('booking_holds').select('lead_id, date, time_slot, created_at').eq('status', 'held').order('created_at');
    if (error) { if (isMissing(error)) return []; fail('Lecture des demandes impossible', error); }
    const rows = (data || []) as { lead_id: string; date: string; time_slot: string; created_at: string }[];
    if (!rows.length) return [];
    const { data: leads } = await db().from('leads').select('id, name, is_test').in('id', rows.map(r => r.lead_id));
    const byId = new Map(((leads || []) as { id: string; name: string; is_test: boolean }[]).map(l => [l.id, l]));
    return rows
        .filter(r => byId.has(r.lead_id) && byId.get(r.lead_id)!.is_test === isTestEnvironment())
        .map(r => ({ leadId: r.lead_id, name: byId.get(r.lead_id)!.name, date: r.date, timeSlot: r.time_slot, heldAt: r.created_at }));
}

// ---------------------------------------------------------------- zones

/**
 * The business's usual zone (« dans notre zone habituelle », told to the client, never a block) and
 * each chef's starting point and how far they go (shown to Elisa only, when she picks who cooks).
 */
export interface ChefZone { address: string; lat: number | null; lon: number | null; maxKm: number | null }
export interface Zones { usualZoneKm: number; baseLat: number | null; baseLon: number | null; chefs: Record<string, ChefZone> }

export async function getZones(): Promise<Zones> {
    const [{ data: biz, error }, { data: staff, error: staffError }] = await Promise.all([
        db().from('businesses').select('usual_zone_km, base_lat, base_lon').eq('id', BUSINESS_ID).maybeSingle(),
        db().from('staff').select('user_id, base_address, base_lat, base_lon, max_km')
    ]);
    if (error || staffError) throw new Error('Zones pas encore activées (migration 018 à lancer dans Supabase).');
    const b = (biz || {}) as { usual_zone_km?: number | string; base_lat?: number | null; base_lon?: number | null };
    const chefs: Record<string, ChefZone> = {};
    for (const r of (staff || []) as { user_id: string; base_address: string | null; base_lat: number | null; base_lon: number | null; max_km: number | string | null }[]) {
        chefs[r.user_id] = { address: r.base_address || '', lat: r.base_lat, lon: r.base_lon, maxKm: r.max_km == null ? null : Number(r.max_km) };
    }
    return { usualZoneKm: Number(b.usual_zone_km ?? 7.5), baseLat: b.base_lat ?? null, baseLon: b.base_lon ?? null, chefs };
}

export async function setChefZone(staffId: string, zone: ChefZone): Promise<void> {
    const { error } = await db().from('staff').update({
        base_address: zone.address.slice(0, 300) || null, base_lat: zone.lat, base_lon: zone.lon,
        max_km: zone.maxKm != null && zone.maxKm > 0 && zone.maxKm < 500 ? Math.round(zone.maxKm * 10) / 10 : null
    }).eq('user_id', staffId);
    if (error) throw new Error(/base_|max_km/.test(error.message) ? 'Lancez la migration 018 dans Supabase.' : error.message);
}

export async function setUsualZone(km: number): Promise<void> {
    if (!(km > 0 && km < 500)) throw new Error('Distance invalide');
    const { error } = await db().from('businesses').update({ usual_zone_km: Math.round(km * 10) / 10 }).eq('id', BUSINESS_ID);
    if (error) throw new Error(/usual_zone/.test(error.message) ? 'Lancez la migration 018 dans Supabase.' : error.message);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Each chef's distance to this client (their own starting point, else the business's). */
export function chefDistances(lead: Lead, zones: Zones | null): Record<string, ChefDistance> {
    if (!zones) return {};
    const out: Record<string, ChefDistance> = {};
    for (const [id, z] of Object.entries(zones.chefs)) {
        const lat = z.lat ?? zones.baseLat, lon = z.lon ?? zones.baseLon;
        const km = lead.lat != null && lead.lon != null && lat != null && lon != null
            ? round1(calculateDistance(lat, lon, lead.lat, lead.lon))
            : (z.lat == null ? lead.distanceKm : null); // no own starting point: the simulator's distance (from Elisa's)
        out[id] = { km, maxKm: z.maxKm, tooFar: km != null && z.maxKm != null && km > z.maxKm };
    }
    return out;
}

/** For the client's booking page: inside the usual zone, outside, or unknown. */
export async function zoneFor(lead: Lead): Promise<'inside' | 'outside' | 'unknown'> {
    const zones = await getZones().catch(() => null);
    const usual = zones?.usualZoneKm ?? 7.5;
    let km = lead.distanceKm;
    if (zones?.baseLat != null && zones.baseLon != null && lead.lat != null && lead.lon != null) {
        km = calculateDistance(zones.baseLat, zones.baseLon, lead.lat, lead.lon);
    }
    if (km == null) return 'unknown';
    return km <= usual ? 'inside' : 'outside';
}

// ---------------------------------------------------------------- test data (previews)

export const TEST_PREFIX = 'TEST · ';

/**
 * Test mode keeps real and test data apart: from a preview only test leads can be acted on
 * (real ones are read-only there), and the live site never acts on a test lead.
 */
export function assertLeadEditable(lead: Lead): void {
    if (isTestEnvironment() && !lead.isTest) throw new Error('Aperçu de test : les vrais leads sont en lecture seule ici.');
    if (!isTestEnvironment() && lead.isTest) throw new Error('Lead de test : utilisez l’aperçu pour le tester.');
}

/**
 * Deletes everything created by tests: test leads (and their held slots), and the « TEST · »
 * clients created by confirming them, with their sessions and recurring series.
 */
export async function deleteTestData(): Promise<{ leads: number; clients: number }> {
    const { data, error } = await db().from('leads').select('id, client_id').eq('is_test', true);
    if (error) fail('Lecture des leads de test impossible', error);
    const rows = (data || []) as { id: string; client_id: string | null }[];
    const clientIds = [...new Set(rows.map(r => r.client_id).filter((id): id is string => Boolean(id)))];
    // Only clients that are clearly test clients (never a real client a test lead could point to)
    const clients = clientIds.length > 0 ? (await listClients()).filter(c => clientIds.includes(c.id) && c.name.startsWith(TEST_PREFIX)) : [];
    for (const client of clients) {
        await db().from('cooking_sessions').delete().eq('client_id', client.id);
        await db().from('session_series').delete().eq('client_id', client.id);
        await deleteClient(client.id);
    }
    if (rows.length > 0) {
        const { error: delError } = await db().from('leads').delete().in('id', rows.map(r => r.id));
        if (delError) fail('Suppression des leads de test impossible', delError);
    }
    return { leads: rows.length, clients: clients.length };
}

/** Who gets the booking requests: BOOKING_OWNER_EMAIL, else the business's owner e-mail. */
export async function ownerEmail(): Promise<string> {
    if (process.env.BOOKING_OWNER_EMAIL) return process.env.BOOKING_OWNER_EMAIL;
    const { data } = await db().from('businesses').select('owner_email').eq('id', BUSINESS_ID).maybeSingle();
    return (data as { owner_email?: string } | null)?.owner_email || '';
}

/** « mardi 14 janvier (matin) » */
export const slotLabel = (date: string, timeSlot: Slot) =>
    `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))} (${timeSlot.toLowerCase()})`;
