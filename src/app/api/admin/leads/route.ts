import { NextRequest, NextResponse } from 'next/server';
import { bookingPausedResponse } from '@/lib/features';
import { requireOwner } from '@/lib/auth';
import { deleteTestData, listLeadsWithHolds } from '@/lib/db/booking';
import { isTestEnvironment } from '@/lib/testMode';
import { listStaff } from '@/lib/db/staff';

/** GET (Elisa only) → every lead with its held slot and who is free to cook it, plus the team's names. */
export async function GET() {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const [items, staff] = await Promise.all([listLeadsWithHolds(), listStaff()]);
        return NextResponse.json({
            testMode: isTestEnvironment(),
            items,
            team: staff.filter(s => s.active).map(s => ({ userId: s.userId, displayName: s.displayName || (s.role === 'owner' ? 'Elisa' : 'Chef'), role: s.role }))
        });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}

/** DELETE ?test=1 (Elisa, previews only) → removes every test lead and what confirming them created. */
export async function DELETE(req: NextRequest) {
    const paused = bookingPausedResponse();
    if (paused) return paused;
    const denied = await requireOwner();
    if (denied) return denied;
    if (!isTestEnvironment() || req.nextUrl.searchParams.get('test') !== '1') {
        return NextResponse.json({ error: 'Disponible seulement sur un aperçu de test' }, { status: 400 });
    }
    try {
        return NextResponse.json({ success: true, ...(await deleteTestData()) });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}
