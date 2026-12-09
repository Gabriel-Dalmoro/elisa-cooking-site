import { NO_INDEX } from '@/lib/seo';

// Personal booking links: never in search results
export const metadata = { title: 'Réserver ma séance', ...NO_INDEX };

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
