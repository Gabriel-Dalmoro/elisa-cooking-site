import { pageMetadata } from '@/lib/seo';
import { Suspense } from 'react';
import { SimulatorForm } from '@/components/simulator/SimulatorForm';
import { getSiteConfig } from '@/lib/googleSheets';
import { getLeadMenuFields } from '@/lib/leadMenu';

export const revalidate = 600; // Revalidate every 10 minutes

export const metadata = pageMetadata({
    title: 'Simuler mon tarif',
    description: 'Calculez en une minute le prix de votre batch cooking à domicile à Annecy, crédit d’impôt de 50 % compris, et recevez votre devis gratuit.',
    path: '/simulateur',
});

export default async function SimulatorPage() {
    const [promoConfig, leadMenu] = await Promise.all([getSiteConfig(), getLeadMenuFields()]);

    return (
        <Suspense fallback={
            <div className="min-h-screen bg-stone-50 flex items-center justify-center">
                <div className="animate-pulse text-stone-400 font-medium">Chargement du simulateur...</div>
            </div>
        }>
            <SimulatorForm promoConfig={promoConfig} leadMenu={leadMenu} />
        </Suspense>
    );
}
