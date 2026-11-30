import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { listLeadsWithHolds } from '@/lib/db/booking';
import { listStaff } from '@/lib/db/staff';

/** GET (Elisa only) → every lead with its held slot and who is free to cook it, plus the team's names. */
export async function GET() {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const [items, staff] = await Promise.all([listLeadsWithHolds(), listStaff()]);
        return NextResponse.json({
            items,
            team: staff.filter(s => s.active).map(s => ({ userId: s.userId, displayName: s.displayName || (s.role === 'owner' ? 'Elisa' : 'Chef'), role: s.role }))
        });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}
