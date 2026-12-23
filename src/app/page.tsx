import { pageMetadata } from '@/lib/seo';
import { HeroSection } from "@/components/home/HeroSection";
import { ProcessSteps } from "@/components/home/ProcessSteps";
import { ValueProps } from "@/components/home/ValueProps";
import { PhotoGallery } from "@/components/home/PhotoGallery";
import { GiftCardSection } from "@/components/home/GiftCardSection";
import { FinalCTA } from "@/components/home/FinalCTA";
import { AvanceImmediateBand } from "@/components/home/AvanceImmediateBand";
import { Suspense } from "react";
import { getTestimonials } from "@/lib/googleSheets";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";

// Revalidate testimonials every 10 minutes
export const revalidate = 600;

// The home page keeps the full title from the layout (no " | Elisa Batch Cooking" added twice)
export const metadata = {
    ...pageMetadata({
        title: 'Cheffe à Domicile & Batch Cooking à Annecy',
        description: 'Simplifiez votre quotidien avec Elisa, votre cheffe à domicile à Annecy. Batch Cooking : des plats sains, frais et faits maison pour toute la semaine. Avance immédiate active : vous ne payez que 50 %.',
        path: '/',
    }),
    title: { absolute: 'Elisa Batch Cooking | Cheffe à Domicile & Batch Cooking à Annecy' },
};

export default async function Home() {
  const testimonials = await getTestimonials();

  return (
    <main className="min-h-screen bg-background">
      <Suspense fallback={<div className="h-[600px] bg-stone-50" />}>
        <HeroSection />
      </Suspense>
      <AvanceImmediateBand />
      <ProcessSteps />
      <TestimonialsSection testimonials={testimonials} />
      <ValueProps />
      <PhotoGallery />
      <GiftCardSection />
      <FinalCTA />
      {/* Additional sections will be added here */}
    </main>
  );
}
