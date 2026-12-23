import { MetadataRoute } from 'next'
import { getPosts } from '@/lib/notion'
import { SITE_URL } from '@/lib/seo'

type Freq = MetadataRoute.Sitemap[number]['changeFrequency']

// Public pages only. Private screens (admin, client links, thank-you pages) stay out.
const PAGES: { path: string; priority: number; changeFrequency: Freq }[] = [
    { path: '', priority: 1, changeFrequency: 'monthly' },
    { path: '/menu', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/simulateur', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/credit-impot', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/carte-cadeau', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/abonnement', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/a-propos', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/blog', priority: 0.6, changeFrequency: 'weekly' },
    { path: '/contact', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/avis', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/cgv', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/politique-de-confidentialite', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/mentions-legales', priority: 0.2, changeFrequency: 'yearly' },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const now = new Date()
    const pages = PAGES.map(p => ({ url: `${SITE_URL}${p.path}`, lastModified: now, changeFrequency: p.changeFrequency, priority: p.priority }))

    // Blog articles come from Notion. If Notion is down, the sitemap still lists the pages above.
    let posts: MetadataRoute.Sitemap = []
    try {
        posts = (await getPosts()).map(post => ({
            url: `${SITE_URL}/blog/${post.slug}`,
            lastModified: validDate(post.date) ?? now,
            changeFrequency: 'monthly' as const,
            priority: 0.5,
        }))
    } catch {
        posts = []
    }
    return [...pages, ...posts]
}

function validDate(value: string | undefined): Date | null {
    const d = value ? new Date(value) : null
    return d && !Number.isNaN(d.getTime()) ? d : null
}
