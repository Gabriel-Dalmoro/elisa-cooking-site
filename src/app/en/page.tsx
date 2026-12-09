import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import { PRICING_CONFIG, sessionPrice, getGroceryUnitCost } from "@/lib/pricing";
import { pageMetadata, faqSchema } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";
import { JsonLd } from "@/components/seo/JsonLd";

/**
 * One page in English for expats, Geneva commuters and holiday-rental guests around Annecy, who ask
 * AI tools and Google in English (« private chef Annecy », « meal prep Annecy »). Prices from lib/pricing.
 */

const eur = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
const TIERS = Object.values(PRICING_CONFIG.TIERS);
const [low, mid, high] = TIERS;
const six = PRICING_CONFIG.TIERS.SIX;
const sixFour = sessionPrice(six, 4);
const radius = BUSINESS.serviceRadiusKm;

const FAQ = [
    {
        q: "What is at-home batch cooking?",
        a: `A chef comes to your home, does the grocery shopping and cooks several dishes for the week in one session (3, 5 or 6 recipes, for 1 to ${PRICING_CONFIG.MAX_PEOPLE} people). The dishes are labelled and stored in your fridge: you just reheat them.`,
    },
    {
        q: "How much does a private chef for weekly meal prep cost in Annecy?",
        a: `${eur(sessionPrice(low, 1))} for ${low.meals} recipes, ${eur(sessionPrice(mid, 1))} for ${mid.meals} recipes and ${eur(sessionPrice(high, 1))} for ${high.meals} recipes for 1 person, plus €${PRICING_CONFIG.EXTRA_PERSON_FEE} per extra person. Example: ${six.meals} recipes for 4 people costs ${eur(sixFour)}. Groceries are extra, at the receipt price.`,
    },
    {
        q: "Is there a tax credit?",
        a: "Yes, for French tax households. Elisa Batch Cooking is a registered home service (Service à la Personne), so 50% of the price comes back as a tax credit. With the URSSAF « avance immédiate », you only pay your 50% when you receive the invoice.",
    },
    {
        q: "Which areas do you cover?",
        a: `Annecy and about ${radius} km around it: ${BUSINESS.towns.slice(1).join(", ")}. Travel is included up to 15 km from Annecy; beyond that it is €0.60 per km.`,
    },
    {
        q: "Can you handle allergies and diets?",
        a: "Yes: vegetarian, vegan, gluten-free, lactose-free, pork-free, halal, nut-free, egg-free and more. Tell me when you book and I plan the menus and shopping around it.",
    },
];

const base = pageMetadata({
    title: "Private chef & weekly meal prep at home in Annecy",
    description: `Elisa, a Ferrandi Paris trained chef, shops and cooks 3 to 6 home-made dishes for your week, in your kitchen in Annecy. From ${eur(sessionPrice(low, 1))} a session; 50% back as a French tax credit.`,
    path: "/en",
    languages: { "fr-FR": "/", "en": "/en" },
});
export const metadata: Metadata = { ...base, openGraph: { ...base.openGraph, locale: "en_GB", alternateLocale: ["fr_FR"] } };

export default function EnglishPage() {
    const groceries = { low: getGroceryUnitCost(4).min, high: getGroceryUnitCost(1).max };
    return (
        <main lang="en" className="min-h-screen bg-stone-50 py-16 md:py-24">
            <JsonLd data={{ ...faqSchema(FAQ), inLanguage: "en" }} />
            <div className="container mx-auto px-4 max-w-4xl space-y-14">
                <header className="grid gap-10 md:grid-cols-[1fr_auto] items-center">
                    <div className="space-y-5">
                        <span className="inline-block px-4 py-1.5 bg-brand-rose/10 text-brand-rose rounded-full text-[10px] font-black uppercase tracking-widest">English</span>
                        <h1 className="text-4xl md:text-5xl font-black text-stone-900 tracking-tight leading-tight">
                            Private chef &amp; weekly meal prep at home in Annecy
                        </h1>
                        <p className="text-lg text-stone-600 leading-relaxed">
                            I&apos;m {BUSINESS.chef}, a chef trained at Ferrandi Paris with 7 years in professional kitchens, including
                            fine-dining and Michelin-starred restaurants, notably in Australia. I shop, then cook 3 to 6 home-made dishes
                            for your week in your own kitchen. You just reheat and enjoy.
                        </p>
                        <p className="text-sm text-stone-500">
                            <Link href="/" hrefLang="fr" className="font-semibold text-brand-rose hover:underline">Version française</Link>
                        </p>
                    </div>
                    <div className="relative h-48 w-48 md:h-56 md:w-56 rounded-full overflow-hidden shadow-xl mx-auto">
                        <Image src="/images/chef-elisa.jpg" alt={`${BUSINESS.chef}, private chef in Annecy`} fill className="object-cover" sizes="224px" />
                    </div>
                </header>

                <section aria-labelledby="how" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-10">
                    <h2 id="how" className="text-2xl md:text-3xl font-black text-stone-900 mb-5">How it works</h2>
                    <ol className="space-y-3 text-stone-600">
                        {[
                            "Pick 3, 5 or 6 recipes from the weekly menu: meat, fish, vegetarian and vegan dishes made with fresh, local, seasonal produce.",
                            "I buy the groceries and cook everything in your kitchen, then clean up.",
                            "Your dishes are labelled and stored in the fridge, with a reheating guide. Dinner is ready all week.",
                        ].map((step, i) => (
                            <li key={step} className="flex gap-3"><span className="font-black text-brand-rose">{i + 1}.</span>{step}</li>
                        ))}
                    </ol>
                </section>

                <section aria-labelledby="prices" className="bg-white rounded-[2rem] border border-stone-100 shadow-sm p-6 md:p-10">
                    <h2 id="prices" className="text-2xl md:text-3xl font-black text-stone-900 mb-5">Prices per session</h2>
                    <table className="w-full text-left">
                        <thead>
                            <tr className="text-[10px] font-black uppercase tracking-widest text-stone-400">
                                <th scope="col" className="py-2">Recipes</th>
                                <th scope="col" className="py-2 text-right">1 person</th>
                                <th scope="col" className="py-2 text-right">2 people</th>
                                <th scope="col" className="py-2 text-right">4 people</th>
                            </tr>
                        </thead>
                        <tbody>
                            {TIERS.map(t => (
                                <tr key={t.id} className="border-t border-stone-100">
                                    <th scope="row" className="py-3 font-bold text-stone-900">{t.meals} recipes</th>
                                    {[1, 2, 4].map(p => <td key={p} className="py-3 text-right font-semibold text-stone-900">{eur(sessionPrice(t, p))}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <ul className="mt-6 space-y-2 text-sm text-stone-600">
                        {[
                            `Groceries extra, at the receipt price: about ${eur(groceries.low)} to ${eur(groceries.high)} per portion.`,
                            "French tax households get 50% back (tax credit), deducted straight from the invoice with the URSSAF « avance immédiate ».",
                            `Subscription: ${PRICING_CONFIG.SUB_DISCOUNT * 100}% off every session (3-month minimum). Gift cards from €150.`,
                        ].map(item => (
                            <li key={item} className="flex gap-2"><Check className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />{item}</li>
                        ))}
                    </ul>
                </section>

                <section aria-labelledby="faq">
                    <h2 id="faq" className="text-2xl md:text-3xl font-black text-stone-900 mb-5">Questions</h2>
                    <div className="space-y-4">
                        {FAQ.map(item => (
                            <article key={item.q} className="bg-white rounded-3xl border border-stone-100 shadow-sm p-6">
                                <h3 className="text-lg font-black text-stone-900 mb-2">{item.q}</h3>
                                <p className="text-stone-600 leading-relaxed">{item.a}</p>
                            </article>
                        ))}
                    </div>
                </section>

                <section className="text-center bg-stone-900 rounded-[2.5rem] p-10 md:p-14">
                    <h2 className="text-2xl md:text-3xl font-black text-white mb-4">Let&apos;s plan your week</h2>
                    <p className="text-stone-400 mb-8">
                        Call or WhatsApp <a href={`tel:${BUSINESS.phone}`} className="font-bold text-white hover:text-brand-rose">+33 7 69 42 00 75</a>,
                        or email <a href={`mailto:${BUSINESS.email}`} className="font-bold text-white hover:text-brand-rose">{BUSINESS.email}</a>.
                        Rated {BUSINESS.googleRating.value.replace(",", ".")}/5 on Google ({BUSINESS.googleRating.count} reviews).
                    </p>
                    <a href={BUSINESS.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-8 py-4 bg-brand-rose text-white rounded-full font-bold shadow-xl shadow-brand-rose/20 hover:scale-105 transition-all">
                        Message me on WhatsApp <ArrowRight className="h-5 w-5" />
                    </a>
                </section>
            </div>
        </main>
    );
}
