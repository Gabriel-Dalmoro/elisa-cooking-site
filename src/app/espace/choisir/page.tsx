import { requireClient } from '@/lib/clientSpace/guard';
import { clientMenuWithRatings } from '@/lib/clientSpace/menu';
import ChooseDishes, { type MenuData } from '@/components/espace/ChooseDishes';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Choisir mes plats' };

export default async function ChoisirPage({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
    const me = await requireClient('/espace/choisir');
    const a = await clientMenuWithRatings(me.client);
    return <ChooseDishes data={a.body as unknown as MenuData} preview={me.preview} initialWeek={(await searchParams).semaine || null} />;
}
