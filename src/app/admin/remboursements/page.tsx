import { redirect } from 'next/navigation';

/** Old address: refunds now live in « Après la séance ». */
export default async function Page({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
    const { session } = await searchParams;
    redirect(session ? `/admin/apres-seance?session=${encodeURIComponent(session)}` : '/admin/apres-seance');
}
