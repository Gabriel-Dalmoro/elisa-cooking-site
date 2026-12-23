import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Abonnement Sérénité',
    description: 'Gardez votre créneau avec Elisa et un tarif préférentiel (-15 %) : des repas faits maison chaque semaine ou chaque mois, sans y penser.',
    path: '/abonnement',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
