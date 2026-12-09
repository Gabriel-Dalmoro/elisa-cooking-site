import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { getPosts } from '@/lib/notion'

export const revalidate = 3600;

// Public pages. No made-up « last modified » dates: only real ones (blog posts), so Google can trust them.
const PAGES: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
    { path: '', priority: 1, changeFrequency: 'weekly' },
    { path: '/tarifs', priority: 0.9, changeFrequency: 'monthly' },
    { path: '/menu', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/simulateur', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/faq', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/credit-impot', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/a-propos', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/carte-cadeau', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/abonnement', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/avis', priority: 0.6, changeFrequency: 'weekly' },
    { path: '/blog', priority: 0.6, changeFrequency: 'weekly' },
    { path: '/contact', priority: 0.6, changeFrequency: 'yearly' },
    { path: '/en', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/cgv', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/mentions-legales', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/politique-de-confidentialite', priority: 0.2, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const pages: MetadataRoute.Sitemap = PAGES.map(p => ({
        url: `${SITE_URL}${p.path}`,
        changeFrequency: p.changeFrequency,
        priority: p.priority,
    }));

    let posts: MetadataRoute.Sitemap = [];
    try {
        // Notion falls back to sample posts when it can't be reached: those have short ids and are left out
        posts = (await getPosts())
            .filter(post => post.id.length > 10 && post.slug)
            .map(post => ({
                url: `${SITE_URL}/blog/${post.slug}`,
                lastModified: post.date ? new Date(post.date) : undefined,
                changeFrequency: 'yearly' as const,
                priority: 0.5,
            }));
    } catch (error) {
        console.error('[sitemap] blog posts unavailable:', error);
    }

    return [...pages, ...posts];
}
