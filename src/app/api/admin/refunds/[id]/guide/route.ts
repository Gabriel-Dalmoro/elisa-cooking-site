import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getRefund } from '@/lib/db/refunds';
import { sessionGuideDishes } from '@/lib/refunds/guide';
import { saveDishNote } from '@/lib/refunds/reheat';

/**
 * The reheating guide of a refund's session (Elisa only).
 * GET → its dishes with how to keep and reheat each
 * PUT { dishName, note } → a note for that dish, used every time it comes back (empty = the rule)
 */
type Params = { params: Promise<{ id: string }> };
const err = (e: unknown, status = 400) => NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status });

export async function GET(_req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        return NextResponse.json({ dishes: await sessionGuideDishes(refund) });
    } catch (e) {
        return err(e, 500);
    }
}

export async function PUT(req: NextRequest, { params }: Params) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const refund = await getRefund((await params).id);
        if (!refund) return err(new Error('Remboursement introuvable'), 404);
        const body = await req.json();
        if (typeof body.dishName !== 'string' || typeof body.note !== 'string') return err(new Error('Données invalides'));
        await saveDishNote(body.dishName, body.note);
        return NextResponse.json({ dishes: await sessionGuideDishes(refund) });
    } catch (e) {
        return err(e);
    }
}
