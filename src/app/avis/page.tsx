import { Star, ExternalLink } from "lucide-react";
import { getTestimonials } from "@/lib/googleSheets";
import { pageMetadata } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";
import { ReviewForm } from "@/components/avis/ReviewForm";

export const revalidate = 600;

export const metadata = pageMetadata({
    title: "Avis clients sur Elisa Batch Cooking, cheffe à domicile à Annecy",
    description: `Ce que les clients disent d'Elisa Batch Cooking, batch cooking à domicile à Annecy : ${BUSINESS.googleRating.value}/5 sur Google (${BUSINESS.googleRating.count} avis). Laissez votre avis.`,
    path: "/avis",
});

export default async function AvisPage() {
    const testimonials = await getTestimonials();

    return (
        <main className="min-h-screen bg-stone-50 px-4 py-16 md:py-24">
            <header className="text-center max-w-2xl mx-auto mb-12 space-y-4">
                <span className="text-xs font-black uppercase tracking-widest text-brand-rose">Votre expérience</span>
                <h1 className="text-4xl md:text-5xl font-black text-stone-900 tracking-tight">Avis clients</h1>
                <p className="text-stone-600">
                    Elisa Batch Cooking est notée <strong className="text-stone-900">{BUSINESS.googleRating.value}/5 sur Google</strong>{" "}
                    ({BUSINESS.googleRating.count} avis, {BUSINESS.googleRating.asOf}).
                </p>
                <a
                    href={BUSINESS.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-white border border-stone-200 px-5 py-2.5 text-sm font-bold text-stone-900 shadow-sm hover:border-brand-rose/40 hover:text-brand-rose transition-colors"
                >
                    Voir et laisser un avis sur Google <ExternalLink className="h-4 w-4" />
                </a>
            </header>

            <ReviewForm />

            {testimonials.length > 0 && (
                <section className="max-w-4xl mx-auto mt-16" aria-labelledby="avis-liste">
                    <h2 id="avis-liste" className="text-2xl md:text-3xl font-black text-stone-900 tracking-tight text-center mb-8">
                        Ils ont goûté la cuisine d&apos;Elisa
                    </h2>
                    <ul className="grid gap-5 md:grid-cols-2">
                        {testimonials.map(t => (
                            <li key={t.id} className="bg-white rounded-3xl p-6 border border-stone-100 shadow-sm">
                                <figure>
                                    <div className="flex gap-1 text-brand-gold mb-3" aria-label={`${t.rating} sur 5`}>
                                        {[...Array(5)].map((_, i) => (
                                            <Star key={i} className={`w-4 h-4 ${i < t.rating ? "fill-current" : "text-stone-100 fill-stone-100"}`} />
                                        ))}
                                    </div>
                                    <blockquote className="text-stone-600 italic leading-relaxed">« {t.message} »</blockquote>
                                    <figcaption className="mt-3 text-xs font-black uppercase tracking-widest text-stone-900/80">{t.name}</figcaption>
                                </figure>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </main>
    );
}
