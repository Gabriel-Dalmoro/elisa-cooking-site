import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Laisser un avis',
    description: 'Vous avez goûté la cuisine d’Elisa ? Partagez votre expérience en quelques mots.',
    path: '/avis',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
