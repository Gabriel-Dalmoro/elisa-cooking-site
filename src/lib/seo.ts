import type { Metadata } from 'next';
import { BUSINESS, BUSINESS_DESCRIPTION, SITE_URL } from '@/lib/site';
import { PRICING_CONFIG, sessionPrice } from '@/lib/pricing';

const DEFAULT_IMAGE = { url: '/images/og-image.png', width: 1200, height: 630, alt: 'Elisa Batch Cooking, cheffe à domicile à Annecy' };

/**
 * A public page's title, description, canonical address and share preview.
 * Each page gets its own: without it, Google and AI tools see every page as the home page.
 * (Next replaces openGraph and twitter whole, so they are rebuilt here every time.)
 */
export function pageMetadata({ title, description, path, image, absoluteTitle, noIndex, languages, type = 'website' }: {
    title: string;
    description: string;
    path: string;
    image?: string;
    absoluteTitle?: boolean;
    noIndex?: boolean;
    languages?: Record<string, string>;
    type?: 'website' | 'article';
}): Metadata {
    const fullTitle = absoluteTitle ? title : `${title} | ${BUSINESS.name}`;
    const images = image ? [{ url: image, width: 1200, height: 630, alt: title }] : [DEFAULT_IMAGE];
    return {
        title: absoluteTitle ? { absolute: title } : title,
        description,
        alternates: { canonical: path, ...(languages ? { languages } : {}) },
        openGraph: { type, locale: 'fr_FR', siteName: BUSINESS.name, url: path, title: fullTitle, description, images },
        twitter: { card: 'summary_large_image', title: fullTitle, description, images: images.map(i => i.url) },
        ...(noIndex ? { robots: { index: false, follow: false } } : {}),
    };
}

/** Pages that must stay out of search results (private links, confirmations). */
export const NO_INDEX: Metadata = { robots: { index: false, follow: false } };

// ── Structured data (schema.org) ───────────────────────────────────────────────

export const ID = {
    business: `${SITE_URL}/#business`,
    person: `${SITE_URL}/#elisa`,
    website: `${SITE_URL}/#website`,
    service: `${SITE_URL}/#batch-cooking`,
};

const abs = (path: string) => `${SITE_URL}${path}`;

/** The offers with their real prices, worked out from the catalogue (lib/pricing). */
function offers() {
    return Object.values(PRICING_CONFIG.TIERS).map(tier => ({
        '@type': 'Offer',
        name: `Séance de batch cooking à domicile : ${tier.meals} recettes`,
        price: sessionPrice(tier, 1),
        priceCurrency: 'EUR',
        url: abs('/tarifs'),
        description: `${tier.meals} recettes pour 1 personne, +${PRICING_CONFIG.EXTRA_PERSON_FEE} € par personne en plus (jusqu'à ${PRICING_CONFIG.MAX_PEOPLE}). Avant crédit d'impôt de 50 %. Courses en plus, au prix du ticket.`,
        areaServed: { '@id': ID.business },
    }));
}

/** Who and what the business is: on every public page, through the root layout. */
export function siteGraph() {
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'LocalBusiness',
                '@id': ID.business,
                name: BUSINESS.name,
                description: BUSINESS_DESCRIPTION,
                url: SITE_URL,
                logo: abs('/images/logo.jpg'),
                image: [abs('/images/og-image.png'), abs('/images/hero-food.png'), abs('/images/chef-elisa.jpg')],
                telephone: BUSINESS.phone,
                email: BUSINESS.email,
                priceRange: '€€',
                currenciesAccepted: 'EUR',
                address: {
                    '@type': 'PostalAddress',
                    streetAddress: BUSINESS.address.street,
                    postalCode: BUSINESS.address.postalCode,
                    addressLocality: BUSINESS.address.city,
                    addressRegion: BUSINESS.address.region,
                    addressCountry: BUSINESS.address.country,
                },
                geo: { '@type': 'GeoCoordinates', latitude: BUSINESS.geo.lat, longitude: BUSINESS.geo.lon },
                areaServed: [
                    {
                        '@type': 'GeoCircle',
                        geoMidpoint: { '@type': 'GeoCoordinates', latitude: BUSINESS.geo.lat, longitude: BUSINESS.geo.lon },
                        geoRadius: BUSINESS.serviceRadiusKm * 1000,
                    },
                    ...BUSINESS.towns.map(name => ({ '@type': 'City', name })),
                ],
                hasMap: BUSINESS.googleMapsUrl,
                founder: { '@id': ID.person },
                employee: { '@id': ID.person },
                identifier: [
                    { '@type': 'PropertyValue', propertyID: 'SIRET', value: BUSINESS.siret },
                    { '@type': 'PropertyValue', propertyID: 'Déclaration Service à la Personne (SAP)', value: BUSINESS.sapNumber },
                ],
                knowsLanguage: ['fr', 'en'],
                sameAs: [BUSINESS.instagram, BUSINESS.googleMapsUrl],
                makesOffer: offers(),
            },
            {
                '@type': 'Person',
                '@id': ID.person,
                name: BUSINESS.chef,
                givenName: 'Elisa',
                familyName: 'Curtelin',
                jobTitle: 'Cheffe à domicile',
                image: abs('/images/chef-elisa.jpg'),
                url: abs('/a-propos'),
                alumniOf: { '@type': 'EducationalOrganization', name: 'Ferrandi Paris', url: 'https://www.ferrandi-paris.fr' },
                worksFor: { '@id': ID.business },
                knowsAbout: ['Batch cooking', 'Cuisine de saison', 'Cuisine du monde', 'Cuisine végétarienne et végane', 'Cuisine française'],
                sameAs: [BUSINESS.instagram],
            },
            {
                '@type': 'Service',
                '@id': ID.service,
                name: 'Batch cooking à domicile à Annecy',
                serviceType: 'Batch cooking et cheffe à domicile',
                description: "Elisa fait les courses, cuisine chez vous 3, 5 ou 6 recettes pour la semaine, puis range les plats étiquetés. Vous n'avez plus qu'à réchauffer.",
                provider: { '@id': ID.business },
                areaServed: BUSINESS.towns.map(name => ({ '@type': 'City', name })),
                offers: offers(),
            },
            {
                '@type': 'WebSite',
                '@id': ID.website,
                url: SITE_URL,
                name: BUSINESS.name,
                inLanguage: 'fr-FR',
                publisher: { '@id': ID.business },
            },
        ],
    };
}

/** FAQPage markup: the questions and answers must be the ones shown on the page. */
export function faqSchema(items: { q: string; a: string }[]) {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: abs(item.path) })),
    };
}
