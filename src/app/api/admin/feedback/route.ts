import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { saveFeedback, setFeedbackStatus, type FeedbackStatus } from '@/lib/db/feedback';
import { getCurrentStaff } from '@/lib/auth';
import { isDeveloper } from '@/lib/usage';

/** POST { message, page } — anyone on the team leaves an idea or reports a problem. */
export async function POST(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        const message = typeof body.message === 'string' ? body.message.trim().slice(0, 5000) : '';
        if (!message) return NextResponse.json({ error: 'Écrivez votre message' }, { status: 400 });
        const result = await saveFeedback({
            staffId: staff.userId,
            authorName: staff.displayName || staff.email || 'Quelqu’un de l’équipe',
            authorRole: staff.role === 'owner' ? 'Administration' : 'Chef',
            page: typeof body.page === 'string' ? body.page.slice(0, 300) : '',
            message,
            userAgent: (req.headers.get('user-agent') || '').slice(0, 300)
        });
        if (!result.saved && !result.notified) {
            return NextResponse.json({ error: 'Message non envoyé. Réessayez plus tard ou écrivez directement à Gabriel.' }, { status: 500 });
        }
        return NextResponse.json({ success: true });
    } catch {
        return NextResponse.json({ error: 'Message non envoyé' }, { status: 400 });
    }
}

/** PATCH { id, status } — the developer marks a message Pas commencé / En cours / Fait (Usage page). */
export async function PATCH(req: NextRequest) {
    if (!isDeveloper(await getCurrentStaff())) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    try {
        const { id, status } = await req.json();
        if (typeof id !== 'string' || !['new', 'seen', 'done'].includes(status)) return NextResponse.json({ error: 'Invalid' }, { status: 400 });
        await setFeedbackStatus(id, status as FeedbackStatus);
        return NextResponse.json({ success: true });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Not saved' }, { status: 500 });
    }
}
