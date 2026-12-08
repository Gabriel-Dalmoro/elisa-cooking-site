import Frame from '@/components/espace/Frame';
import MyDishes from '@/components/espace/MyDishes';
import { firstName, requireClient } from '@/lib/clientSpace/guard';
import { cookedWeeks, listRatings } from '@/lib/clientSpace/dishes';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mes plats' };

export default async function PlatsPage() {
    const me = await requireClient('/espace/plats');
    const [weeks, ratings] = await Promise.all([cookedWeeks(me.client.id).catch(() => []), listRatings(me.client.id)]);
    return (
        <Frame initial={firstName(me.client.name).charAt(0).toUpperCase()} preview={me.preview}>
            <MyDishes weeks={weeks} ratings={Object.fromEntries(ratings)} />
        </Frame>
    );
}
