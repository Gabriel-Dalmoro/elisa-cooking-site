import { NO_INDEX } from '@/lib/seo';

// Personal menu-choice links: never in search results
export const metadata = { title: 'Choisir mes plats', ...NO_INDEX };

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
