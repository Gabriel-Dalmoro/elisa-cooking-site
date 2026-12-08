import { NextRequest, NextResponse } from 'next/server';
import { canWrite, getCurrentClient } from '@/lib/clientSpace/auth';
import { clientMenuWithRatings, submitChoices } from '@/lib/clientSpace/menu';

/**
 * « Mon espace »: the open menus (GET) and sending the choices (POST), for the signed-in client.
 * Same rules as the personal link (lib/clientSpace/menu.ts), plus the client's ♥ / « pas pour moi »
 * on each dish. A preview look-alike never saves anything.
 */
const SIGN_IN = { error: 'Connectez-vous pour continuer.', signIn: true };

export async function GET() {
    const me = await getCurrentClient();
    if (!me) return NextResponse.json(SIGN_IN, { status: 401 });
    try {
        const a = await clientMenuWithRatings(me.client);
        return NextResponse.json({ ...a.body, preview: me.preview }, { status: a.status });
    } catch (e) {
        console.error('[espace menu]', e);
        return NextResponse.json({ error: 'Erreur de chargement' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const me = await getCurrentClient();
    if (!me) return NextResponse.json(SIGN_IN, { status: 401 });
    try {
        const body = await req.json();
        const a = await submitChoices(me.client, body, req.nextUrl.origin, !canWrite(me));
        return NextResponse.json(a.body, { status: a.status });
    } catch (e) {
        console.error('[espace menu POST]', e);
        return NextResponse.json({ error: 'Erreur lors de l’enregistrement' }, { status: 500 });
    }
}
