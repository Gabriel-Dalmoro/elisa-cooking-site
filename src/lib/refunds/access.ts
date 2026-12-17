import type { CurrentStaff } from '../auth';
import { canAccessSession, isOwner } from '../access';
import { getSession } from '../db/sessions';
import { getRefund, type Refund } from '../db/refunds';
import type { BookingSession } from '../types/cooking-ops';

/**
 * A refund, if this member of the team may see it: the owner sees every refund, a chef the refunds
 * of the sessions they cooked. A refund whose session is gone: the owner only.
 */
export async function refundForStaff(staff: CurrentStaff, id: string): Promise<{ refund: Refund; session: BookingSession | null } | null> {
    const refund = await getRefund(id).catch(() => null);
    if (!refund) return null;
    const session = refund.sessionId ? await getSession(refund.sessionId).catch(() => null) : null;
    if (session ? !canAccessSession(staff, session) : !isOwner(staff)) return null;
    return { refund, session };
}
