import { BUSINESS, BUSINESS_DESCRIPTION, SITE_URL } from '@/lib/site';
import { PRICING_CONFIG, sessionPrice } from '@/lib/pricing';

/**
 * llms.txt: a short plain-text summary for AI tools (llmstxt.org). Few AI search engines read it
 * yet, so it is a small extra; the pages and their structured data do the real work.
 */
export const dynamic = 'force-static';

export function GET() {
    const tiers = Object.values(PRICING_CONFIG.TIERS)
        .map(t => `${t.meals} recettes : ${sessionPrice(t, 1)} € pour 1 personne`)
        .join(' ; ');
    const body = `# ${BUSINESS.name}

> ${BUSINESS_DESCRIPTION}

- Cheffe : ${BUSINESS.chef}, formée à Ferrandi Paris, 7 ans en cuisine (restaurants gastronomiques et étoilés)
- Service : batch cooking à domicile, 3, 5 ou 6 recettes pour la semaine, 1 à ${PRICING_CONFIG.MAX_PEOPLE} personnes
- Prix par séance : ${tiers} ; +${PRICING_CONFIG.EXTRA_PERSON_FEE} € par personne en plus. Courses en plus, au ticket.
- Avantage fiscal : Service à la Personne n° ${BUSINESS.sapNumber}, crédit d'impôt de 50 %, avance immédiate URSSAF (vous ne payez que 50 %)
- Zone : ${BUSINESS.towns.join(', ')} (environ ${BUSINESS.serviceRadiusKm} km autour d'Annecy)
- Avis : ${BUSINESS.googleRating.value}/5 sur Google (${BUSINESS.googleRating.count} avis)
- Contact : ${BUSINESS.phoneDisplay} · ${BUSINESS.email} · ${BUSINESS.address.street}, ${BUSINESS.address.postalCode} ${BUSINESS.address.city}

## Pages

- [Tarifs](${SITE_URL}/tarifs): prix détaillés selon recettes et personnes, courses, abonnement, bons cadeaux
- [Questions fréquentes](${SITE_URL}/faq): service, prix, crédit d'impôt, zone, allergies, réservation
- [Crédit d'impôt et avance immédiate](${SITE_URL}/credit-impot): comment ne payer que 50 %
- [Menu de la semaine](${SITE_URL}/menu): les plats proposés cette semaine
- [À propos d'Elisa](${SITE_URL}/a-propos): parcours de la cheffe
- [Avis clients](${SITE_URL}/avis)
- [English](${SITE_URL}/en): private chef & weekly meal prep in Annecy
`;
    return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
