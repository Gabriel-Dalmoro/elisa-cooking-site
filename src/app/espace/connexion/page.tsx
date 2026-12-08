import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { getCurrentClient } from '@/lib/clientSpace/auth';
import { isPreviewWithoutLogin } from '@/lib/previewAccess';
import { listClients } from '@/lib/db/clients';
import LoginForm from '@/components/espace/LoginForm';

export const dynamic = 'force-dynamic';

const safeNext = (n: unknown) => (typeof n === 'string' && /^\/espace(\/[\w\-/]*)?$/.test(n) ? n : '/espace');

export default async function ConnexionPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = safeNext((await searchParams).next);
    const me = await getCurrentClient();
    if (me && !me.preview) redirect(next);
    // Preview: look at any client's space without their password (nothing is saved)
    const preview = isPreviewWithoutLogin((await headers()).get('host'));
    const clients = preview ? (await listClients().catch(() => [])).map(c => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, 'fr')) : [];
    return <LoginForm next={next} previewClients={preview ? clients : null} />;
}
