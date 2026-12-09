import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Bon cadeau batch cooking à Annecy, dès 150 €',
    description: "Offrez une séance de batch cooking à domicile à Annecy : 3 à 6 plats maison pour 4 personnes, de 150 € à 270 €. Envoyé par e-mail, valable 6 mois.",
    path: '/carte-cadeau',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
