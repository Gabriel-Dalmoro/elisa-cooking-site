import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { isOwner } from '@/lib/access';
import { getRefundSettings, listRefundRows, missingSettings } from '@/lib/db/refunds';
import { todayParis } from '@/lib/db/booking';
import { isTestEnvironment } from '@/lib/testMode';
import { BUSINESS_OPTIONS } from '@/lib/businessOptions';

/**
 * « Après la séance »: the finished sessions of the last weeks and what the client gets after each one
 * (the reheating guide, and the grocery refund when the business does the groceries).
 * Elisa: every session, with refunds and her details for the documents.
 * A chef: their own sessions, guide only (a refund carries the business's bank details).
 */
export async function GET() {
    const { staff, denied } = await requireStaff();
    if (denied) return denied;
    try {
        const today = todayParis();
        const owner = isOwner(staff);
        const groceries = owner && BUSINESS_OPTIONS.groceries;
        const list = await listRefundRows(today);
        if (!owner) {
            return NextResponse.json({
                today, testMode: isTestEnvironment(), owner: false, groceries: false, settings: null, missing: [], others: [],
                rows: list.rows.filter(r => r.assignedTo === staff.userId).map(r => ({ ...r, refund: null }))
            });
        }
        const settings = groceries ? await getRefundSettings() : null;
        return NextResponse.json({
            today, testMode: isTestEnvironment(), owner: true, groceries,
            settings, missing: settings ? missingSettings(settings) : [],
            rows: groceries ? list.rows : list.rows.map(r => ({ ...r, refund: null })),
            others: groceries ? list.others : []
        });
    } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, { status: 500 });
    }
}
