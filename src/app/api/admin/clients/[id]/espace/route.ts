import { NextRequest, NextResponse } from 'next/server';
import { getCurrentStaff, requireOwner } from '@/lib/auth';
import { accountStatus, inviteClient, revokeClient } from '@/lib/clientSpace/auth';
import { sendWelcome } from '@/lib/clientSpace/mail';

/**
 * Owner only: a client's « Mon espace » access. GET = status; POST { action: 'invite' } creates the
 * login (or re-sends) with a fresh welcome link, e-mailed to the client and returned to copy
 * (WhatsApp); POST { action: 'revoke' } removes the login (the client record stays).
 */
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
    const denied = await requireOwner(); if (denied) return denied;
    try {
        return NextResponse.json(await accountStatus((await params).id));
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur' }, { status: 500 });
    }
}

export async function POST(req: NextRequest, { params }: Ctx) {
    const denied = await requireOwner(); if (denied) return denied;
    const id = (await params).id;
    const body = await req.json().catch(() => ({}));
    try {
        if (body.action === 'revoke') {
            await revokeClient(id);
            return NextResponse.json({ ok: true, status: await accountStatus(id) });
        }
        if (body.action === 'invite') {
            const staff = await getCurrentStaff();
            const { token, email, firstName } = await inviteClient(id, staff && !staff.isPreview ? staff.userId : null);
            const url = `${req.nextUrl.origin}/espace/bienvenue/${token}`;
            const sent = await sendWelcome(email, firstName, url, 'Elisa');
            return NextResponse.json({ ok: true, url, email, sent, status: await accountStatus(id) });
        }
        return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur' }, { status: 400 });
    }
}
