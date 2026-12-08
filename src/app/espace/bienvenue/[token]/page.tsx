import SetPasswordPage from '@/components/espace/SetPasswordPage';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
    return <SetPasswordPage token={(await params).token} kind="welcome" />;
}
