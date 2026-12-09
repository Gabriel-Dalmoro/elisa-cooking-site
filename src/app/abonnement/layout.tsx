import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Abonnement batch cooking : -15 % sur chaque séance',
    description: "Une séance de batch cooking à domicile à Annecy 1× par mois, 2× par mois ou chaque semaine, avec 15 % de remise. Engagement 3 mois, pause possible.",
    path: '/abonnement',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
