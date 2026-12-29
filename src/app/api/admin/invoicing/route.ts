import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { billingRange, loadBillingOverview } from '@/lib/db/invoicing';
import { syncRange } from '@/lib/cookingOps';

/**
 * Facturation overview (Elisa only): sessions waiting to be invoiced, grouped by client with
 * their due date, plus open invoices. ?sync=1 first brings the sessions up to date from Google
 * Calendar (if Google can't be reached, the stored ones are shown with `syncError`). Prices never leave owner-only routes.
 */
export async function GET(req: NextRequest) {
    const denied = await requireOwner();
    if (denied) return denied;
    try {
        let syncError: string | null = null;
        if (req.nextUrl.searchParams.get('sync') === '1') {
            const { startIso, endIso, today } = await billingRange();
            const sync = await syncRange(startIso, endIso, today)
                .catch(e => ({ ok: false, error: e instanceof Error ? e.message : 'Erreur' }));
            if (!sync.ok) {
                console.error('Invoicing calendar sync failed:', sync.error);
                syncError = sync.error || 'Erreur';
            }
        }
        return NextResponse.json({ ...(await loadBillingOverview()), syncError });
    } catch (error) {
        console.error('Invoicing overview failed:', error);
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Erreur serveur' }, { status: 500 });
    }
}
