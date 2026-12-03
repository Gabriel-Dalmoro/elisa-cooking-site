import type { Refund, RefundSettings } from '../db/refunds';
import { getSession } from '../db/sessions';
import { dishesOfSession } from '../sessionDishes';
import { getGuideSettings, guideDishes, type GuideDish } from './reheat';
import { buildGuidePdf, guideFileName } from './pdf';

/** The dishes of the refund's session, each with how to keep and reheat it. */
export async function sessionGuideDishes(refund: Refund): Promise<GuideDish[]> {
    const session = refund.sessionId ? await getSession(refund.sessionId) : null;
    if (!session) return [];
    return guideDishes(await dishesOfSession(session));
}

/** The reheating guide PDF for the refund's session. */
export async function buildSessionGuide(refund: Refund, settings: RefundSettings): Promise<{ pdf: Uint8Array; name: string }> {
    const guide = await getGuideSettings();
    const dishes = await sessionGuideDishes(refund);
    const pdf = await buildGuidePdf({ clientName: refund.clientName, sessionDate: refund.sessionDate, settings, guide, dishes });
    return { pdf, name: guideFileName(refund.clientName, refund.sessionDate) };
}
