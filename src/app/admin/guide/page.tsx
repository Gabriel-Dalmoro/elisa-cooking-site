import { redirect } from 'next/navigation';

/** Old address: each client's reheating guide is now checked in « Après la séance », session by session. */
export default function Page() {
    redirect('/admin/apres-seance');
}
