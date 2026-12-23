import type { Metadata } from 'next';
import { PRIVATE_PAGE } from '@/lib/seo';
import { getCurrentStaff } from '@/lib/auth';
import { listStaff } from '@/lib/db/staff';
import AdminShell from '@/components/admin/AdminShell';
import { StaffProvider, ChefSummary } from '@/components/admin/StaffContext';
import PreviewViewAs from '@/components/admin/PreviewViewAs';
import { PausedModulesProvider } from '@/components/admin/FeatureContext';
import { bookingLive, mailLive } from '@/lib/features';
import UsageTracker from '@/components/admin/UsageTracker';
import { isDeveloper, shouldTrack } from '@/lib/usage';

// Who is signed in changes per request
export const dynamic = 'force-dynamic';

// Private: never in search engines
export const metadata: Metadata = { title: 'Espace admin', ...PRIVATE_PAGE };

/**
 * Every admin page: the app frame (left menu, phone top and bottom bars) and who is signed in,
 * so pages can hide what a chef can't use (the server enforces it anyway).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const staff = await getCurrentStaff();

    // The team's chefs, for assignment pickers and colours (owner, or preview to switch views)
    let chefs: ChefSummary[] = [];
    if (staff && (staff.role === 'owner' || staff.isPreview)) {
        try {
            chefs = (await listStaff())
                .filter(s => s.role === 'chef')
                .map(s => ({ userId: s.userId, displayName: s.displayName || s.email, city: s.city, active: s.active }));
        } catch (e) {
            console.error('[admin layout] team lookup failed:', e);
        }
    }

    return (
        <StaffProvider
            value={{
                role: staff?.role || null,
                userId: staff?.userId || null,
                displayName: staff?.displayName || null,
                isPreview: Boolean(staff?.isPreview),
                chefs
            }}
        >
            <PausedModulesProvider value={[...(bookingLive() ? [] : ['booking']), ...(mailLive() ? [] : ['mail'])]}>
                <AdminShell role={staff?.role || null} displayName={staff?.displayName || null} businessName="Elisa Batch Cooking" developer={isDeveloper(staff)}>
                    {children}
                </AdminShell>
            </PausedModulesProvider>
            <PreviewViewAs />
            {/* Which pages are used (live site, Elisa and the chefs only) */}
            {shouldTrack(staff) && <UsageTracker />}
        </StaffProvider>
    );
}
