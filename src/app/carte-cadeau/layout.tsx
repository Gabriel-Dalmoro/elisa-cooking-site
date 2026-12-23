import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Bon cadeau batch cooking',
    description: 'Offrez une semaine de repas sains et faits maison, cuisinés à domicile par Elisa à Annecy. Idéal pour jeunes parents, anniversaires et fêtes.',
    path: '/carte-cadeau',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
