import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'À propos d’Elisa, cheffe à domicile à Annecy',
    description: 'Rencontrez Elisa, cuisinière depuis 7 ans : son parcours, sa cuisine du monde et sa façon de préparer vos repas de la semaine chez vous, à Annecy.',
    path: '/a-propos',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
