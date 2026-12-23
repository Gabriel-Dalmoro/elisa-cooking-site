import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Contact',
    description: 'Une question sur le batch cooking ou le chef à domicile à Annecy ? Écrivez à Elisa par e-mail, WhatsApp ou via le formulaire.',
    path: '/contact',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
