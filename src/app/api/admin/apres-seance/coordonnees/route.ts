import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { isOwner } from '@/lib/access';
import { getChefDetails, getRefundSettings, saveChefDetails, saveRefundSettings } from '@/lib/db/refunds';

/**
 * « Mes coordonnées »: the details printed on the signed-in person's refund requests.
 * The owner: the business's (and the payment terms). A chef: their own name, phone and bank —
 * the document keeps the business's name, logo and terms.
 * GET → { owner, details } · PUT { details } → saves them
 */
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET() {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        if (isOwner(staff)) return NextResponse.json({ owner: true, details: await getRefundSettings() });
        const me = await getChefDetails(staff.userId);
        return NextResponse.json({ owner: false, details: me?.details || null });
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const { details } = await req.json();
        if (!details || typeof details !== 'object') return err(new Error('Données invalides'));
        if (isOwner(staff)) await saveRefundSettings(details);
        else await saveChefDetails(staff.userId, details);
        return NextResponse.json({ success: true });
    } catch (e) {
        return err(e);
    }
}
