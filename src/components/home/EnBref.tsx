import Link from "next/link";
import { BUSINESS } from "@/lib/site";
import { PRICING_CONFIG, sessionPrice } from "@/lib/pricing";

const fmt = (n: number) => `${n % 1 === 0 ? n : n.toFixed(2).replace(".", ",")}\u00a0€`;

/**
 * « Elisa en bref »: the key facts in plain sentences. People skim it, and AI tools quote it
 * (they lift short, self-contained facts). Prices come from lib/pricing, so they never drift.
 */
export function EnBref({ className = "" }: { className?: string }) {
    const tiers = Object.values(PRICING_CONFIG.TIERS);
    const cheapest = Math.min(...tiers.map(t => sessionPrice(t, 1)));
    const six = PRICING_CONFIG.TIERS.SIX;
    const sixForFour = sessionPrice(six, 4);

    const facts: { label: string; value: React.ReactNode }[] = [
        { label: "La cheffe", value: <>{BUSINESS.chef}, formée à Ferrandi Paris, 7 ans en cuisine dont des restaurants gastronomiques et étoilés.</> },
        { label: "Le service", value: <>Je fais vos courses et je cuisine chez vous 3, 5 ou 6 plats maison pour la semaine, pour 1 à {PRICING_CONFIG.MAX_PEOPLE} personnes. Les plats sont étiquetés et rangés.</> },
        { label: "Le prix", value: <>Dès {fmt(cheapest)} la séance, soit {fmt(cheapest / 2)} avec l&apos;avance immédiate. Exemple : {six.meals} recettes pour 4 personnes, {fmt(sixForFour)}, vous payez {fmt(sixForFour / 2)}. Courses en plus, au prix du ticket. <Link href="/tarifs" className="font-semibold text-brand-rose hover:underline">Tous les tarifs</Link></> },
        { label: "L'avantage fiscal", value: <>Service à la personne déclaré (n° {BUSINESS.sapNumber}) : 50 % de crédit d&apos;impôt, déduit dès la facture avec l&apos;avance immédiate URSSAF.</> },
        { label: "La zone", value: <>Annecy et environ {String(BUSINESS.serviceRadiusKm).replace(".", ",")} km autour : {BUSINESS.towns.slice(1).join(", ")}. Au-delà, sur demande.</> },
        { label: "Les avis", value: <>{BUSINESS.googleRating.value}/5 sur Google ({BUSINESS.googleRating.count} avis). <Link href="/avis" className="font-semibold text-brand-rose hover:underline">Lire les avis</Link></> },
        { label: "Les options", value: <>Abonnement : -{PRICING_CONFIG.SUB_DISCOUNT * 100} % sur chaque séance (3 mois minimum). Bon cadeau dès 150 €, valable 6 mois.</> },
        { label: "Le contact", value: <><a href={`tel:${BUSINESS.phone}`} className="font-semibold text-stone-900 hover:text-brand-rose">{BUSINESS.phoneDisplay}</a> · <a href={`mailto:${BUSINESS.email}`} className="hover:text-brand-rose">{BUSINESS.email}</a></> },
    ];

    return (
        <section className={`py-16 bg-white ${className}`} aria-labelledby="en-bref">
            <div className="container mx-auto px-4 max-w-4xl">
                <h2 id="en-bref" className="text-3xl md:text-4xl font-black text-stone-900 tracking-tight text-center mb-8">
                    Elisa Batch Cooking <span className="text-brand-rose">en bref</span>
                </h2>
                <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2 bg-stone-50 rounded-[2rem] border border-stone-100 p-6 md:p-10">
                    {facts.map(f => (
                        <div key={f.label}>
                            <dt className="text-[10px] font-black uppercase tracking-widest text-brand-rose mb-1">{f.label}</dt>
                            <dd className="text-sm md:text-base text-stone-600 leading-relaxed">{f.value}</dd>
                        </div>
                    ))}
                </dl>
            </div>
        </section>
    );
}
