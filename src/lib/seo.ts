import type { Metadata } from 'next';

/** The site's public address. The bare domain redirects here, so links, sitemap and robots use it. */
export const SITE_URL = 'https://www.elisabatchcooking.com';
export const SITE_NAME = 'Elisa Batch Cooking';
export const OG_IMAGE = {
    url: '/images/og-elisa.png',
    width: 1200,
    height: 630,
    alt: 'Elisa Batch Cooking, cheffe à domicile à Annecy',
};

/**
 * Title, description, link preview (Open Graph) and canonical address for one public page.
 * `title` is the page's own words: the layout adds " | Elisa Batch Cooking".
 * Next does not merge openGraph between levels, so each page gets the full set, image included.
 */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
    const fullTitle = `${title} | ${SITE_NAME}`;
    return {
        title,
        description,
        alternates: { canonical: path },
        openGraph: {
            type: 'website',
            locale: 'fr_FR',
            siteName: SITE_NAME,
            url: path,
            title: fullTitle,
            description,
            images: [OG_IMAGE],
        },
        twitter: {
            card: 'summary_large_image',
            title: fullTitle,
            description,
            images: [OG_IMAGE.url],
        },
    };
}

/** Private screens (admin, client links, thank-you pages): never in search results. */
export const PRIVATE_PAGE: Metadata = {
    robots: { index: false, follow: false, nocache: true },
};
