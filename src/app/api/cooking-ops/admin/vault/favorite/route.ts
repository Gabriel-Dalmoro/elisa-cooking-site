import { NextRequest, NextResponse } from 'next/server';
import { setDishFavorite } from '@/lib/db/vault';
import { requireOwner } from '@/lib/auth';
import type { WeeklyDish } from '@/lib/types/cooking-ops';

/** POST { dish, favorite } → stars a dish of the week (saved into the bank if it isn't there yet). */
export async function POST(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        const body = await req.json();
        const dish = body.dish as WeeklyDish | undefined;
        if (!dish || typeof dish.name !== 'string' || typeof body.favorite !== 'boolean') {
            return NextResponse.json({ error: 'Plat manquant' }, { status: 400 });
        }
        return NextResponse.json({ success: true, recipe: await setDishFavorite(dish, body.favorite) });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 400 });
    }
}
