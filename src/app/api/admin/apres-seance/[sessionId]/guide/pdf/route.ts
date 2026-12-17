import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { canAccessSession } from '@/lib/access';
import { getSession } from '@/lib/db/sessions';
import { getClientById } from '@/lib/db/clients';
import { getRefundSettings } from '@/lib/db/refunds';
import { buildSessionGuide } from '@/lib/refunds/guide';

/** GET → the client's reheating guide for this session, as a PDF. ?download=1 to save it. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const session = await getSession((await params).sessionId);
        if (!session || !canAccessSession(staff, session)) return NextResponse.json({ error: 'Séance introuvable' }, { status: 404 });
        const client = session.clientId ? await getClientById(session.clientId).catch(() => null) : null;
        const { pdf, name } = await buildSessionGuide(session, client?.name || session.clientName, await getRefundSettings());
        return new NextResponse(Buffer.from(pdf), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `${req.nextUrl.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${name}"`,
                'Cache-Control': 'no-store'
            }
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
