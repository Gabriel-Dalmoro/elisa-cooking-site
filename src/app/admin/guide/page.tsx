import { redirect } from 'next/navigation';

/** Old address: the reheating guide now lives in « Après la séance », tab « Guide de la semaine ». */
export default async function Page({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
    const { week } = await searchParams;
    redirect(`/admin/apres-seance?onglet=guide${week ? `&week=${encodeURIComponent(week)}` : ''}`);
}
