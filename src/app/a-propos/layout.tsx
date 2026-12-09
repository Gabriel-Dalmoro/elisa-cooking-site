import { pageMetadata, breadcrumbSchema } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';

// The page itself is interactive (client side): its title, description and structured data live here
export const metadata = pageMetadata({
    title: "Elisa Curtelin, cheffe à domicile à Annecy formée à Ferrandi",
    description: "Elisa Curtelin, cheffe formée à Ferrandi Paris, 7 ans en cuisine dont des maisons étoilées, cuisine aujourd'hui vos repas de la semaine chez vous à Annecy.",
    path: '/a-propos',
});

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <JsonLd data={{
                '@context': 'https://schema.org',
                '@type': 'ProfilePage',
                url: 'https://www.elisabatchcooking.com/a-propos',
                mainEntity: { '@id': 'https://www.elisabatchcooking.com/#elisa' },
            }} />
            <JsonLd data={breadcrumbSchema([{ name: 'Accueil', path: '/' }, { name: 'À propos', path: '/a-propos' }])} />
            {children}
        </>
    );
}
