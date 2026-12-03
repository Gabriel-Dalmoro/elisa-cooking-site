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
export default async function UsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
    if (!isDeveloper(await getCurrentStaff())) notFound();
    const d = Number((await searchParams).days);
    const days = [7, 30, 90].includes(d) ? d : 30;
    return (
        <div className="min-h-screen bg-[#FAFAF9]">
            <AdminPageHeader title="Usage de l’admin" meta="Développeur uniquement · personne d’autre ne voit cette page" />
            <UsageReport days={days} />
        </div>
    );
}
