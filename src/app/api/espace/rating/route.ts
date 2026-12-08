import { NextRequest, NextResponse } from 'next/server';
import { canWrite, getCurrentClient } from '@/lib/clientSpace/auth';
import { setRating } from '@/lib/clientSpace/dishes';

/** POST { dishName, rating: 'love' | 'nope' | null }: the client's ♥ / « pas pour moi » on a dish. */
export async function POST(req: NextRequest) {
    const me = await getCurrentClient();
    if (!me) return NextResponse.json({ error: 'Connectez-vous pour continuer.' }, { status: 401 });
    try {
        const { dishName, rating } = await req.json();
        if (typeof dishName !== 'string' || !dishName.trim()) return NextResponse.json({ error: 'Plat inconnu' }, { status: 400 });
        const r = rating === 'love' || rating === 'nope' ? rating : null;
        if (canWrite(me)) await setRating(me.client.id, dishName, r);
        return NextResponse.json({ ok: true, preview: me.preview });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Enregistrement impossible' }, { status: 500 });
    }
}
