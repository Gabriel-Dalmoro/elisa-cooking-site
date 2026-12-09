import { HeroSection } from "@/components/home/HeroSection";
import { ProcessSteps } from "@/components/home/ProcessSteps";
import { ValueProps } from "@/components/home/ValueProps";
import { PhotoGallery } from "@/components/home/PhotoGallery";
import { GiftCardSection } from "@/components/home/GiftCardSection";
import { FinalCTA } from "@/components/home/FinalCTA";
import { AvanceImmediateBand } from "@/components/home/AvanceImmediateBand";
import { getTestimonials } from "@/lib/googleSheets";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { EnBref } from "@/components/home/EnBref";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Elisa Batch Cooking | Cheffe à domicile & batch cooking à Annecy",
  absoluteTitle: true,
  description: "Elisa, cheffe formée à Ferrandi, cuisine chez vous à Annecy 3 à 6 plats maison pour la semaine. Dès 120 € la séance, 60 € avec l'avance immédiate.",
  path: "/",
  languages: { "fr-FR": "/", "en": "/en" },
});

// Revalidate testimonials every 10 minutes
export const revalidate = 600;

export default async function Home() {
  const testimonials = await getTestimonials();

  return (
    <main className="min-h-screen bg-background">
      {/* Not streamed: the page's main heading stays at the top of the HTML, where search and AI tools read first */}
      <HeroSection />
      <AvanceImmediateBand />
      <ProcessSteps />
      <TestimonialsSection testimonials={testimonials} />
      <ValueProps />
      <EnBref />
      <PhotoGallery />
      <GiftCardSection />
      <FinalCTA />
    </main>
  );
}
