import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { listAllHearts } from '@/lib/db/hearts';

/** GET → { hearts: { clientId: [dish names] } }: the dishes each client ♥ on their choice link. */
export async function GET() {
    const { denied } = await requireStaff();
    if (denied) return denied;
    return NextResponse.json({ hearts: await listAllHearts() });
}
