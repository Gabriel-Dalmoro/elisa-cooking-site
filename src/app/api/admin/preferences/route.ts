import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { cleanShortcuts } from '@/lib/adminNav';

/**
 * The signed-in person's own admin choices (migration 012, staff_preferences).
 * GET → { shortcuts: string[] | null } (null = defaults) · PUT { shortcuts } → saved, cleaned.
 * The preview without login has no account: it answers « not stored » and the page keeps the
 * choice in the browser.
 */
const isUuid = (v: string) => /^[0-9a-f-]{36}$/.test(v);

export async function GET() {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    if (!isUuid(staff.userId)) return NextResponse.json({ shortcuts: null, stored: false });
    const { data, error } = await getSupabaseAdmin().from('staff_preferences').select('shortcuts').eq('staff_id', staff.userId).maybeSingle();
    if (error) return NextResponse.json({ shortcuts: null, stored: false });
    return NextResponse.json({ shortcuts: (data as { shortcuts: string[] | null } | null)?.shortcuts ?? null, stored: true });
}

export async function PUT(req: NextRequest) {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const body = await req.json();
        if (!Array.isArray(body.shortcuts) || body.shortcuts.length > 20) return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
        const shortcuts = cleanShortcuts(staff.role, body.shortcuts.filter((h: unknown): h is string => typeof h === 'string'));
        if (!isUuid(staff.userId)) return NextResponse.json({ shortcuts, stored: false });
        const { error } = await getSupabaseAdmin().from('staff_preferences')
            .upsert({ staff_id: staff.userId, shortcuts, updated_at: new Date().toISOString() }, { onConflict: 'staff_id' });
        if (error) {
            const missing = /staff_preferences/.test(error.message) && /exist|schema cache/i.test(error.message);
            return NextResponse.json({ error: missing ? 'Relancez la migration 012 pour enregistrer vos raccourcis.' : error.message }, { status: 400 });
        }
        return NextResponse.json({ shortcuts, stored: true });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 400 });
    }
}
