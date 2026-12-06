import { NextRequest, NextResponse } from 'next/server';
import { bookingPausedResponse } from '@/lib/features';
import { requireStaff } from '@/lib/auth';
import { listStaff } from '@/lib/db/staff';
import { addTimeOff, getZones, listAvailability, listTimeOff, removeTimeOff, setAvailability, setChefZone, setUsualZone, todayParis } from '@/lib/db/booking';
import { addDays } from '@/lib/booking/availability';

/**
 * Working slots and time off. Elisa sees and edits everyone's; a chef only their own.
 * GET → { team, availability, timeOff (next 6 months) }
 * PUT { staffId, rows: [{ weekday, timeSlot }] } → replaces that person's weekly slots
 * POST { staffId, from, to, timeSlot: 'Matin' | 'Après-midi' | null, note } → time off
 * DELETE ?id= → removes a time off
 * PATCH { staffId, zone: { address, lat, lon, maxKm } } → a chef's travel zone · { usualZoneKm } (Elisa) → the business's usual zone
 */
type Staff = NonNullable<Awaited<ReturnType<typeof requireStaff>>['staff']>;
const canEdit = (staff: Staff, staffId: string) => staff.role === 'owner' || staff.userId === staffId;
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET() {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const today = todayParis();
        const [team, availability, timeOff, zones] = await Promise.all([listStaff(), listAvailability(), listTimeOff(today, addDays(today, 183)), getZones().catch(() => null)]);
        const visible = team.filter(t => t.active && (staff.role === 'owner' || t.userId === staff.userId));
        const ids = new Set(visible.map(t => t.userId));
        return NextResponse.json({
            team: visible.map(t => ({ userId: t.userId, displayName: t.displayName, role: t.role })),
            availability: availability.filter(a => ids.has(a.staffId)),
            timeOff: timeOff.filter(o => ids.has(o.staffId)),
            // null = migration 018 not run yet (the zone cards are then hidden)
            zones: zones ? Object.fromEntries(Object.entries(zones.chefs).filter(([id]) => ids.has(id))) : null,
            usualZoneKm: zones && staff.role === 'owner' ? zones.usualZoneKm : null
        });
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (typeof body.staffId !== 'string' || !Array.isArray(body.rows) || body.rows.length > 14) return err(new Error('Données invalides'));
        if (!canEdit(staff, body.staffId)) return err(new Error('Accès refusé'), 403);
        await setAvailability(body.staffId, body.rows.map((r: { weekday?: unknown; timeSlot?: unknown }) => ({ weekday: Number(r.weekday), timeSlot: r.timeSlot as 'Matin' | 'Après-midi' })));
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function POST(req: NextRequest) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        const iso = /^\d{4}-\d{2}-\d{2}$/;
        if (typeof body.staffId !== 'string' || !iso.test(body.from) || !iso.test(body.to || body.from)) return err(new Error('Dates invalides'));
        if (!canEdit(staff, body.staffId)) return err(new Error('Accès refusé'), 403);
        const slot = body.timeSlot === 'Matin' || body.timeSlot === 'Après-midi' ? body.timeSlot : null;
        await addTimeOff(body.staffId, body.from, body.to || body.from, slot, typeof body.note === 'string' ? body.note : '');
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function DELETE(req: NextRequest) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const id = req.nextUrl.searchParams.get('id') || '';
        if (!/^[0-9a-f-]{36}$/.test(id)) return err(new Error('Absence introuvable'));
        await removeTimeOff(id, staff.role === 'owner' ? undefined : staff.userId);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}

export async function PATCH(req: NextRequest) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (body.usualZoneKm !== undefined) {
            if (staff.role !== 'owner') return err(new Error('Accès refusé'), 403);
            await setUsualZone(Number(body.usualZoneKm));
            return NextResponse.json({ success: true });
        }
        const z = body.zone || {};
        if (typeof body.staffId !== 'string' || typeof z.address !== 'string') return err(new Error('Données invalides'));
        if (!canEdit(staff, body.staffId)) return err(new Error('Accès refusé'), 403);
        const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        await setChefZone(body.staffId, { address: z.address, lat: n(z.lat), lon: n(z.lon), maxKm: n(z.maxKm) });
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
