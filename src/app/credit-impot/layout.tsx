import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Crédit d’impôt de 50 % et avance immédiate',
    description: 'Service à la personne déclaré : avec l’avance immédiate, vous ne payez que la moitié du prix dès la facture. Comment ça marche, simplement expliqué.',
    path: '/credit-impot',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
