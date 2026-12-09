import { Suspense } from 'react';
import { SimulatorForm } from '@/components/simulator/SimulatorForm';
import { getSiteConfig } from '@/lib/googleSheets';
import { getLeadMenuFields } from '@/lib/leadMenu';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
    title: 'Simulateur de tarif : batch cooking à domicile à Annecy',
    description: "Calculez en 2 minutes le prix d'une séance de batch cooking à domicile à Annecy : 3, 5 ou 6 recettes, 1 à 6 personnes, abonnement -15 % et avance immédiate de 50 %.",
    path: '/simulateur',
});

export const revalidate = 600; // Revalidate every 10 minutes

export default async function SimulatorPage() {
    const [promoConfig, leadMenu] = await Promise.all([getSiteConfig(), getLeadMenuFields()]);

    return (
        // No « loading » text in the fallback: it would be the first words search and AI tools read on this page
        <Suspense fallback={<div className="min-h-screen bg-stone-50" aria-busy="true" />}>
            <SimulatorForm promoConfig={promoConfig} leadMenu={leadMenu} />
        </Suspense>
    );
}
