import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: '/',
            // The admin, the API, and personal links sent to clients are not for search engines
            // (the pages also say "noindex" themselves, in case a link is shared somewhere)
            disallow: ['/admin', '/api/', '/choisir/', '/reserver/', '/welcome-villa', '/carte-cadeau/merci', '/wa'],
        },
        sitemap: `${SITE_URL}/sitemap.xml`,
        host: SITE_URL,
    }
}
