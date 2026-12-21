import { NextRequest, NextResponse } from 'next/server';
import { getClientByToken } from '@/lib/db/clients';
import { setHeart } from '@/lib/db/hearts';

/** PUBLIC, behind the client's link: POST { token, name, on } — ♥ a dish, or take the ♥ off. */
export async function POST(req: NextRequest) {
    try {
        const { token, name, on } = await req.json();
        if (typeof token !== 'string' || typeof name !== 'string' || !name.trim() || typeof on !== 'boolean') {
            return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
        }
        const client = await getClientByToken(token);
        if (!client) return NextResponse.json({ error: 'Ce lien n’est pas valide.' }, { status: 404 });
        await setHeart(client.id, name, on);
        return NextResponse.json({ success: true });
    } catch (e) {
        console.error('Saving a heart failed:', e);
        return NextResponse.json({ error: 'Pas enregistré, réessayez.' }, { status: 500 });
    }
}
