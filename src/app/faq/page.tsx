import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PRICING_CONFIG, sessionPrice, getGroceryUnitCost } from "@/lib/pricing";
import { pageMetadata, faqSchema, breadcrumbSchema } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";
import { JsonLd } from "@/components/seo/JsonLd";

/**
 * Questions people (and AI tools) ask before booking, each answered first in one or two sentences.
 * Facts come from the CGV, the tax-credit page and lib/pricing: change them there first, then here.
 * The FAQPage structured data is built from the same list, so page and markup always match.
 */

const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")}\u00a0€`;
const [low, mid, high] = Object.values(PRICING_CONFIG.TIERS);
const six = PRICING_CONFIG.TIERS.SIX;
const sixFour = sessionPrice(six, 4);
const groceriesLow = getGroceryUnitCost(4).min;
const groceriesHigh = getGroceryUnitCost(1).max;
const radius = String(BUSINESS.serviceRadiusKm).replace(".", ",");

type Item = { q: string; a: string; link?: { href: string; label: string } };

const SECTIONS: { title: string; items: Item[] }[] = [
    {
        title: "Le service",
        items: [
            {
                q: "Qu'est-ce que le batch cooking à domicile ?",
                a: `Une cheffe vient chez vous, fait les courses et cuisine en une séance plusieurs plats pour la semaine (3, 5 ou 6 recettes, pour 1 à ${PRICING_CONFIG.MAX_PEOPLE} personnes). Les plats sont étiquetés et rangés dans votre frigo : vous n'avez plus qu'à les réchauffer.`,
            },
            {
                q: "Qui est la cheffe ?",
                a: `${BUSINESS.chef}, formée à Ferrandi Paris. Elle cuisine depuis 7 ans, dont dans des restaurants gastronomiques et étoilés, notamment en Australie, et s'inspire de ses voyages en Amérique du Sud, en Asie et en Afrique.`,
                link: { href: "/a-propos", label: "Le parcours d'Elisa" },
            },
            {
                q: "Puis-je choisir les plats ?",
                a: "Oui. Chaque semaine, je publie une carte avec des plats viande, poisson, végétariens et végans. Avant chaque séance, on choisit ensemble vos plats sur cette carte, et j'adapte les menus à vos goûts.",
                link: { href: "/menu", label: "La carte de la semaine" },
            },
            {
                q: "Tenez-vous compte des allergies et des régimes ?",
                a: "Oui. Dites-moi vos allergies et votre régime (végétarien, végan, sans gluten, sans lactose, sans porc, halal, sans arachides, sans fruits à coque, sans œufs…) : je les prends en compte dans les menus et les courses.",
            },
            {
                q: "Combien de temps se conservent les plats ?",
                a: "Chaque plat est étiqueté. Avec la séance, vous recevez un guide de réchauffage qui indique, plat par plat, combien de jours il se garde au frigo, s'il se congèle et comment le réchauffer.",
            },
        ],
    },
    {
        title: "Les prix",
        items: [
            {
                q: "Combien coûte une séance de batch cooking à domicile à Annecy ?",
                a: `${eur(sessionPrice(low, 1))} pour ${low.meals} recettes, ${eur(sessionPrice(mid, 1))} pour ${mid.meals} recettes et ${eur(sessionPrice(high, 1))} pour ${high.meals} recettes, pour 1 personne, puis ${PRICING_CONFIG.EXTRA_PERSON_FEE} € par personne en plus. Exemple : ${six.meals} recettes pour 4 personnes, ${eur(sixFour)}, soit ${eur(sixFour / 2)} avec l'avance immédiate.`,
                link: { href: "/tarifs", label: "Tous les tarifs" },
            },
            {
                q: "Les courses sont-elles comprises ?",
                a: `Non. Je fais les courses, je vous montre le ticket de caisse et vous me remboursez le montant exact sous 48 heures. Comptez environ ${eur(groceriesLow)} à ${eur(groceriesHigh)} par portion selon le nombre de personnes. Les courses ne comptent pas dans le crédit d'impôt.`,
            },
            {
                q: "Y a-t-il une formule d'abonnement ?",
                a: `Oui : l'option Sérénité donne ${PRICING_CONFIG.SUB_DISCOUNT * 100} % de remise sur chaque séance, 1× par mois, 2× par mois ou chaque semaine. Engagement de 3 mois minimum, facturation mensuelle, pause possible en prévenant 7 jours avant.`,
                link: { href: "/abonnement", label: "L'abonnement" },
            },
            {
                q: "Peut-on offrir une séance ?",
                a: "Oui, avec un bon cadeau de 150 € à 270 € (3 à 6 recettes pour 4 personnes). Il est envoyé par e-mail et valable 6 mois. Les courses restent à payer par le bénéficiaire, et un bon cadeau n'ouvre pas droit au crédit d'impôt.",
                link: { href: "/carte-cadeau", label: "Offrir un bon cadeau" },
            },
        ],
    },
    {
        title: "Crédit d'impôt et avance immédiate",
        items: [
            {
                q: "Le batch cooking à domicile donne-t-il droit au crédit d'impôt ?",
                a: `Oui. Elisa Batch Cooking est un Service à la Personne déclaré (n° ${BUSINESS.sapNumber}) : 50 % de la prestation vous revient en crédit d'impôt, même si vous ne payez pas d'impôts.`,
                link: { href: "/credit-impot", label: "Crédit d'impôt et avance immédiate" },
            },
            {
                q: "Comment fonctionne l'avance immédiate ?",
                a: "Je vous inscris au service de l'URSSAF ; vous activez votre espace sur particulier.urssaf.fr une seule fois. À chaque séance, vous validez la demande de paiement sous 48 h et seuls 50 % vous sont prélevés : l'URSSAF me règle l'autre moitié. Le service est gratuit et optionnel.",
            },
            {
                q: "Qui peut bénéficier de l'avance immédiate ?",
                a: "Il faut une adresse en France, un numéro fiscal valide, avoir fait au moins une déclaration de revenus, être le seul déclarant du foyer à utiliser des services à la personne, et ne pas payer avec des CESU préfinancés ni bénéficier d'une aide comme l'APA ou la PCH.",
            },
            {
                q: "Y a-t-il un plafond ?",
                a: "Oui : 12 000 € de dépenses par an, soit 6 000 € de crédit d'impôt. Ce plafond peut être majoré selon votre situation familiale ou si vous avez des personnes à charge.",
            },
        ],
    },
    {
        title: "Réservation et zone",
        items: [
            {
                q: "Dans quelles villes intervenez-vous ?",
                a: `À Annecy et environ ${radius} km autour : ${BUSINESS.towns.slice(1).join(", ")}. Le déplacement est compris jusqu'à 15 km d'Annecy ; au-delà, il est facturé 0,60 € par kilomètre. Vous habitez plus loin ? Écrivez-moi.`,
            },
            {
                q: "Comment réserver ?",
                a: `Faites une simulation en ligne en 2 minutes et envoyez votre demande : je vous recontacte pour fixer la date. Vous pouvez aussi m'appeler au ${BUSINESS.phoneDisplay}, m'écrire sur WhatsApp ou à ${BUSINESS.email}.`,
                link: { href: "/simulateur", label: "Simuler mon tarif" },
            },
            {
                q: "Que se passe-t-il si j'annule ?",
                a: "Remboursement complet si vous annulez dans les 2 heures après la réservation. Plus de 48 heures avant la séance : remboursement moins 50 € de frais de dossier. Moins de 48 heures avant : la séance reste due.",
                link: { href: "/cgv", label: "Conditions générales de vente" },
            },
        ],
    },
];

const ALL = SECTIONS.flatMap(s => s.items);

export const metadata = pageMetadata({
    title: "Questions fréquentes sur le batch cooking à domicile à Annecy",
    description: "Prix, courses, crédit d'impôt, zone, allergies, conservation, abonnement, bons cadeaux : les réponses d'Elisa, cheffe à domicile à Annecy.",
    path: "/faq",
});

export default function FaqPage() {
    return (
        <main className="min-h-screen bg-stone-50 py-16 md:py-24">
            <JsonLd data={faqSchema(ALL)} />
            <JsonLd data={breadcrumbSchema([{ name: "Accueil", path: "/" }, { name: "FAQ", path: "/faq" }])} />
            <div className="container mx-auto px-4 max-w-3xl">
                <header className="text-center mb-12 space-y-4">
                    <span className="inline-block px-4 py-1.5 bg-brand-rose/10 text-brand-rose rounded-full text-[10px] font-black uppercase tracking-widest">FAQ</span>
                    <h1 className="text-4xl md:text-5xl font-black text-stone-900 tracking-tight leading-tight">
                        Questions fréquentes sur le batch cooking à domicile
                    </h1>
                    <p className="text-stone-600 text-lg">Tout ce qu&apos;on me demande avant une première séance à Annecy.</p>
                </header>

                <div className="space-y-12">
                    {SECTIONS.map(section => (
                        <section key={section.title}>
                            <h2 className="text-xs font-black uppercase tracking-[0.25em] text-stone-500 mb-4">{section.title}</h2>
                            <div className="space-y-4">
                                {section.items.map(item => (
                                    <article key={item.q} className="bg-white rounded-3xl border border-stone-100 shadow-sm p-6 md:p-8">
                                        <h3 className="text-lg md:text-xl font-black text-stone-900 mb-3">{item.q}</h3>
                                        <p className="text-stone-600 leading-relaxed">{item.a}</p>
                                        {item.link && (
                                            <Link href={item.link.href} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-brand-rose hover:underline">
                                                {item.link.label} <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        )}
                                    </article>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>

                <div className="mt-16 text-center bg-stone-900 rounded-[2.5rem] p-10 md:p-14">
                    <h2 className="text-2xl md:text-3xl font-black text-white mb-4">Une autre question ?</h2>
                    <p className="text-stone-400 mb-8">
                        Appelez-moi au <a href={`tel:${BUSINESS.phone}`} className="font-bold text-white hover:text-brand-rose">{BUSINESS.phoneDisplay}</a> ou écrivez-moi.
                    </p>
                    <Link href="/contact" className="inline-flex items-center gap-2 px-8 py-4 bg-brand-rose text-white rounded-full font-bold shadow-xl shadow-brand-rose/20 hover:scale-105 transition-all">
                        Me contacter <ArrowRight className="h-5 w-5" />
                    </Link>
                </div>
            </div>
        </main>
    );
}
