import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Contact : réserver une cheffe à domicile à Annecy',
    description: "Réservez une séance de batch cooking à domicile à Annecy : 07 69 42 00 75, WhatsApp ou contactchefelisa@gmail.com. Réponse rapide.",
    path: '/contact',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
