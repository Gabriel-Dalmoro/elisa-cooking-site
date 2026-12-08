import { NextRequest, NextResponse } from 'next/server';
import { canWrite, getCurrentClient } from '@/lib/clientSpace/auth';
import { saveDiet } from '@/lib/clientSpace/profile';

/** « Mon compte »: allergies (add only) and dislikes. */
export async function POST(req: NextRequest) {
    const me = await getCurrentClient();
    if (!me) return NextResponse.json({ error: 'Connectez-vous pour continuer.' }, { status: 401 });
    try {
        const body = await req.json().catch(() => ({}));
        const r = await saveDiet(me.client, body, !canWrite(me));
        return NextResponse.json({ ok: true, ...r, preview: me.preview });
    } catch (e) {
        console.error('[espace profile]', e);
        return NextResponse.json({ error: 'Enregistrement impossible. Réessayez.' }, { status: 500 });
    }
}
