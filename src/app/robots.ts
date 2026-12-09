import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

// Everyone may read the public site, AI search bots included (being read is how a business gets cited).
// The admin and the API stay out. Private links (/reserver, /choisir) are not blocked here on purpose:
// they carry a noindex tag, which bots can only see if they may open the page.
export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/admin', '/api/', '/welcome-villa'],
        },
        sitemap: `${SITE_URL}/sitemap.xml`,
        host: SITE_URL,
    }
}
