import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PRICING_CONFIG, sessionPrice, getGroceryUnitCost } from "@/lib/pricing";
import { pageMetadata, breadcrumbSchema } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";
import { JsonLd } from "@/components/seo/JsonLd";

/**
 * The prices as plain text and tables (the simulator is interactive: search and AI tools can't read
 * a price out of it). Every number comes from lib/pricing, the simulator's own source.
 */

const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")}\u00a0€`;
const TIERS = Object.values(PRICING_CONFIG.TIERS);
const PEOPLE = Array.from({ length: PRICING_CONFIG.MAX_PEOPLE }, (_, i) => i + 1);
const [low, mid, high] = TIERS;
const six = PRICING_CONFIG.TIERS.SIX;
const subPct = PRICING_CONFIG.SUB_DISCOUNT * 100;
const example = { full: sessionPrice(six, 4), sub: sessionPrice(six, 4, true) };

// Gift card packs (4 people), as sold on /carte-cadeau
const GIFT_PACKS = [
    { name: "Découverte", recipes: 3, price: 150 },
    { name: "Spécial", recipes: 4, price: 190 },
    { name: "Famille", recipes: 5, price: 230 },
    { name: "Confort", recipes: 6, price: 270 },
];

export const metadata = pageMetadata({
    title: "Tarifs du batch cooking à domicile à Annecy",
    description: `Batch cooking à domicile à Annecy : ${eur(sessionPrice(low, 1))}, ${eur(sessionPrice(mid, 1))} ou ${eur(sessionPrice(high, 1))} la séance (3, 5 ou 6 recettes), +${PRICING_CONFIG.EXTRA_PERSON_FEE} € par personne. Vous ne payez que 50 % avec l'avance immédiate.`,
    path: "/tarifs",
});

export default function TarifsPage() {
    return (
        <main className="min-h-screen bg-stone-50 py-16 md:py-24">
            <JsonLd data={breadcrumbSchema([{ name: "Accueil", path: "/" }, { name: "Tarifs", path: "/tarifs" }])} />
            <div className="container mx-auto px-4 max-w-5xl space-y-14">
                <header className="text-center max-w-3xl mx-auto space-y-5">
                    <span className="inline-block px-4 py-1.5 bg-brand-rose/10 text-brand-rose rounded-full text-[10px] font-black uppercase tracking-widest">Tarifs</span>
                    <h1 className="text-4xl md:text-5xl font-black text-stone-900 tracking-tight leading-tight">
                        Tarifs du batch cooking à domicile à Annecy
                    </h1>
                    <p className="text-lg text-stone-600 leading-relaxed">
                        Une séance coûte <strong className="text-stone-900">{eur(sessionPrice(low, 1))}</strong> ({low.meals} recettes),{" "}
                        <strong className="text-stone-900">{eur(sessionPrice(mid, 1))}</strong> ({mid.meals} recettes) ou{" "}
                        <strong className="text-stone-900">{eur(sessionPrice(high, 1))}</strong> ({high.meals} recettes) pour 1 personne,
                        puis {PRICING_CONFIG.EXTRA_PERSON_FEE} € par personne en plus. Avec l&apos;avance immédiate de crédit d&apos;impôt,
                        vous ne payez que <strong className="text-stone-900">la moitié</strong>, dès la facture. Les courses sont en plus, au prix du ticket.
                    </p>
                </header>

                {/* Price grid */}
                <section aria-labelledby="grille" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-10">
                    <h2 id="grille" className="text-2xl md:text-3xl font-black text-stone-900 tracking-tight mb-2">Prix d&apos;une séance</h2>
                    <p className="text-stone-500 text-sm mb-6">
                        En gras : le prix de la prestation. En dessous : ce que vous payez avec l&apos;avance immédiate (50 %).
                    </p>
                    <div className="overflow-x-auto -mx-2">
                        <table className="w-full min-w-[640px] text-left border-separate border-spacing-x-2 border-spacing-y-1">
                            <caption className="sr-only">Prix d&apos;une séance de batch cooking selon le nombre de recettes et de personnes</caption>
                            <thead>
                                <tr className="text-[10px] font-black uppercase tracking-widest text-stone-400">
                                    <th scope="col" className="py-2">Formule</th>
                                    {PEOPLE.map(p => <th key={p} scope="col" className="py-2 text-right">{p} pers.</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {TIERS.map(tier => (
                                    <tr key={tier.id} className={tier.isRecommended ? "bg-brand-rose/5" : ""}>
                                        <th scope="row" className="py-3 pl-2 rounded-l-xl font-bold text-stone-900 whitespace-nowrap">
                                            {tier.meals} recettes
                                            {tier.isRecommended && <span className="block text-[10px] font-black uppercase tracking-widest text-brand-rose">Le plus choisi</span>}
                                        </th>
                                        {PEOPLE.map(p => {
                                            const price = sessionPrice(tier, p);
                                            return (
                                                <td key={p} className="py-3 text-right last:rounded-r-xl last:pr-2">
                                                    <span className="block font-black text-stone-900">{eur(price)}</span>
                                                    <span className="block text-xs text-emerald-700">{eur(price / 2)}</span>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-sm text-stone-600 mt-6">
                        <strong className="text-stone-900">Exemple :</strong> {six.meals} recettes pour 4 personnes, {eur(example.full)}.
                        Avec l&apos;avance immédiate, l&apos;URSSAF en règle {eur(example.full / 2)} et vous payez {eur(example.full / 2)}.
                        En abonnement (-{subPct} %), la séance passe à {eur(example.sub)}, soit {eur(example.sub / 2)} pour vous.
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                        <Link href="/simulateur" className="inline-flex items-center gap-2 px-6 py-3 bg-brand-rose text-white rounded-full font-bold shadow-lg shadow-brand-rose/20 hover:scale-105 transition-all">
                            Simuler mon tarif et réserver <ArrowRight className="h-4 w-4" />
                        </Link>
                        <Link href="/credit-impot" className="inline-flex items-center gap-2 px-6 py-3 bg-stone-100 text-stone-900 rounded-full font-bold hover:bg-stone-200 transition-all">
                            Comment marche l&apos;avance immédiate ?
                        </Link>
                    </div>
                </section>

                <div className="grid gap-6 md:grid-cols-2">
                    {/* Included */}
                    <section aria-labelledby="inclus" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-8">
                        <h2 id="inclus" className="text-xl font-black text-stone-900 mb-4">Ce que comprend le prix</h2>
                        <ul className="space-y-3 text-stone-600">
                            {[
                                "Les menus, préparés pour vous selon vos goûts, allergies et régimes",
                                "Les courses : je choisis et j'achète des produits frais, locaux et de saison",
                                "La cuisine chez vous, puis le rangement des plats étiquetés",
                                "Le déplacement jusqu'à 15 km d'Annecy (au-delà : 0,60 € par km)",
                            ].map(item => (
                                <li key={item} className="flex gap-3"><Check className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />{item}</li>
                            ))}
                        </ul>
                    </section>

                    {/* Groceries */}
                    <section aria-labelledby="courses" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-8">
                        <h2 id="courses" className="text-xl font-black text-stone-900 mb-2">Les courses, en plus</h2>
                        <p className="text-stone-600 text-sm mb-4">
                            Je vous montre le ticket de caisse et vous me remboursez le montant exact sous 48 h. Les courses ne comptent pas
                            dans le crédit d&apos;impôt. Estimation par portion :
                        </p>
                        <table className="w-full text-sm">
                            <tbody>
                                {[1, 2, 3, 4].map(p => {
                                    const c = getGroceryUnitCost(p);
                                    return (
                                        <tr key={p} className="border-t border-stone-100">
                                            <th scope="row" className="py-2 text-left font-semibold text-stone-900">{p === 4 ? "4 personnes et plus" : `${p} personne${p > 1 ? "s" : ""}`}</th>
                                            <td className="py-2 text-right text-stone-600">{eur(c.min)} à {eur(c.max)} par portion</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </section>

                    {/* Subscription */}
                    <section aria-labelledby="abo" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-8">
                        <h2 id="abo" className="text-xl font-black text-stone-900 mb-2">Abonnement : -{subPct} % sur chaque séance</h2>
                        <p className="text-stone-600 text-sm leading-relaxed">
                            Une séance 1× par mois, 2× par mois ou chaque semaine, avec {subPct} % de remise. Engagement de 3 mois minimum,
                            facturation mensuelle, pause possible en prévenant 7 jours avant.{" "}
                            <Link href="/abonnement" className="font-semibold text-brand-rose hover:underline">Voir l&apos;abonnement</Link>
                        </p>
                    </section>

                    {/* Gift cards */}
                    <section aria-labelledby="cadeau" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-8">
                        <h2 id="cadeau" className="text-xl font-black text-stone-900 mb-2">Bons cadeaux, pour 4 personnes</h2>
                        <ul className="text-sm text-stone-600 space-y-1 mb-3">
                            {GIFT_PACKS.map(p => (
                                <li key={p.name} className="flex justify-between border-t border-stone-100 pt-1">
                                    <span>Pack {p.name} : {p.recipes} recettes</span><strong className="text-stone-900">{eur(p.price)}</strong>
                                </li>
                            ))}
                        </ul>
                        <p className="text-stone-600 text-sm leading-relaxed">
                            Valable 6 mois, envoyé par e-mail. Courses en plus. Un bon cadeau n&apos;ouvre pas droit au crédit d&apos;impôt.{" "}
                            <Link href="/carte-cadeau" className="font-semibold text-brand-rose hover:underline">Offrir un bon cadeau</Link>
                        </p>
                    </section>
                </div>

                {/* Zone */}
                <section aria-labelledby="zone" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-8">
                    <h2 id="zone" className="text-xl font-black text-stone-900 mb-2">Zone d&apos;intervention</h2>
                    <p className="text-stone-600 leading-relaxed">
                        Je cuisine chez vous à Annecy et environ {String(BUSINESS.serviceRadiusKm).replace(".", ",")} km autour :{" "}
                        {BUSINESS.towns.join(", ")}. Vous habitez un peu plus loin ?{" "}
                        <Link href="/contact" className="font-semibold text-brand-rose hover:underline">Écrivez-moi</Link>, on trouve souvent une solution.
                    </p>
                </section>

                <p className="text-center text-sm text-stone-500">
                    Une question sur les prix ? Voir la <Link href="/faq" className="font-semibold text-brand-rose hover:underline">FAQ</Link> ou
                    appelez le <a href={`tel:${BUSINESS.phone}`} className="font-semibold text-stone-900 hover:text-brand-rose">{BUSINESS.phoneDisplay}</a>.
                </p>
            </div>
        </main>
    );
}
