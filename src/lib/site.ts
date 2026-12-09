/**
 * The business facts, in one place. The website, its structured data (schema.org), the sitemap
 * and llms.txt all read them from here, so they always say the same thing as each other.
 * Keep them identical to the Google Business Profile: AI answers trust facts that agree.
 */

/** The one address of the site: the bare domain redirects here. */
export const SITE_URL = 'https://www.elisabatchcooking.com';

export const BUSINESS = {
    name: 'Elisa Batch Cooking',
    chef: 'Elisa Curtelin',
    chefFirstName: 'Elisa',
    category: 'Cheffe à domicile et batch cooking',
    phone: '+33769420075',
    phoneDisplay: '07 69 42 00 75',
    email: 'contactchefelisa@gmail.com',
    instagram: 'https://www.instagram.com/elisabatchcooking/',
    whatsapp: 'https://wa.me/33769420075',
    siret: '95318342300011',
    sapNumber: '953183423',
    // Same address as the Google Business Profile
    address: { street: '37 Rue Carnot', postalCode: '74000', city: 'Annecy', region: 'Haute-Savoie', country: 'FR' },
    geo: { lat: 45.9024, lon: 6.1250 },
    serviceRadiusKm: 7.5,
    // Communes within the usual zone (about 7.5 km around Annecy)
    towns: [
        'Annecy', 'Annecy-le-Vieux', 'Seynod', 'Cran-Gevrier', 'Meythet', 'Pringy',
        'Épagny Metz-Tessy', 'Poisy', 'Argonay', 'Chavanod', 'Sévrier', 'Veyrier-du-Lac'
    ],
    // Google Business Profile. TODO: replace by the profile's own share link (Maps → Partager)
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Elisa%20Batch%20Cooking%2037%20Rue%20Carnot%20Annecy',
    // Update by hand from the Google Business Profile
    googleRating: { value: '5,0', count: 11, asOf: 'décembre 2026' },
} as const;

export const BUSINESS_DESCRIPTION =
    "Elisa Batch Cooking : Elisa Curtelin, cheffe formée à Ferrandi Paris, fait vos courses et cuisine chez vous, " +
    "à Annecy, 3 à 6 plats maison pour toute la semaine. Service à la personne déclaré (SAP) : avec l'avance " +
    "immédiate de crédit d'impôt, vous ne payez que 50 % de la prestation.";
