import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { isOwner } from '@/lib/access';
import { buildTodo } from '@/lib/todo';

/** GET → « À faire »: what needs attention now, most urgent first (the home page shows the first few). */
export async function GET() {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const items = await buildTodo({ owner: isOwner(staff), chefId: staff.userId });
        return NextResponse.json({ items });
    } catch (e) {
        return NextResponse.json({ items: [], error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 200 });
    }
}
