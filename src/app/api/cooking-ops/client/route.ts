import { NextRequest, NextResponse } from 'next/server';
import { getClientByToken } from '@/lib/db/clients';
import { hasActiveAccount } from '@/lib/clientSpace/auth';
import { clientMenuPayload, NOT_FOUND, submitChoices } from '@/lib/clientSpace/menu';

/**
 * PUBLIC endpoint behind the client's personal link (/choisir/[token]). The logic is shared with
 * « Mon espace » (lib/clientSpace/menu.ts). Once the client has an account (password set), the link
 * only says « sign in »: their allergies and choices are behind the password from then on.
 */
const SIGN_IN = { error: 'Votre espace est protégé par un mot de passe : connectez-vous pour choisir vos plats.', signIn: '/espace/connexion?next=/espace/choisir' };

export async function GET(req: NextRequest) {
    try {
        const token = new URL(req.url).searchParams.get('token') || '';
        const client = await getClientByToken(token);
        if (!client) return NextResponse.json(NOT_FOUND, { status: 404 });
        if (await hasActiveAccount(client.id)) return NextResponse.json(SIGN_IN, { status: 403 });
        const a = await clientMenuPayload(client);
        return NextResponse.json(a.body, { status: a.status });
    } catch (error) {
        console.error('Error fetching client cooking data:', error);
        return NextResponse.json({ error: 'Erreur interne du serveur' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        if (typeof body?.token !== 'string') return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
        const client = await getClientByToken(body.token);
        if (!client) return NextResponse.json(NOT_FOUND, { status: 404 });
        if (await hasActiveAccount(client.id)) return NextResponse.json(SIGN_IN, { status: 403 });
        const a = await submitChoices(client, body, req.nextUrl.origin);
        return NextResponse.json(a.body, { status: a.status });
    } catch (error) {
        console.error('Error saving client selection:', error);
        return NextResponse.json({ error: 'Erreur lors de l’enregistrement' }, { status: 500 });
    }
}
