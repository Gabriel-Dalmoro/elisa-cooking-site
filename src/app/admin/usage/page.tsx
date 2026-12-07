import { notFound } from 'next/navigation';
import { getCurrentStaff } from '@/lib/auth';
import { isDeveloper } from '@/lib/usage';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import UsageReport from '@/components/admin/usage/UsageReport';

export const dynamic = 'force-dynamic';

/**
 * Developer only (Gabriel, DEVELOPER_EMAILS): how Elisa and the chefs use the admin.
 * For anyone else this page doesn't exist (404) and isn't in the menu.
 */
export default async function UsagePage({ searchParams }: { searchParams: Promise<{ days?: string; who?: string; me?: string }> }) {
    if (!isDeveloper(await getCurrentStaff())) notFound();
    const q = await searchParams;
    const d = Number(q.days);
    const days = q.days !== undefined && [7, 30, 90, 365, 0].includes(d) ? d : 30;
    // who: 'team' (everyone but you) or one person; me=1 adds your own visits
    const who = typeof q.who === 'string' && /^[\w:\- .’']{1,80}$/.test(q.who) ? q.who : 'team';
    return (
        <div className="min-h-screen bg-[#FAFAF9]">
            <AdminPageHeader title="Admin usage" meta="Developer only · nobody else can see this page" />
            <UsageReport days={days} who={who} me={q.me === '1'} />
        </div>
    );
}
