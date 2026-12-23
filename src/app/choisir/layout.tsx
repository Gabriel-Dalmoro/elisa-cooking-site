import type { Metadata } from 'next';
import { PRIVATE_PAGE } from '@/lib/seo';

// Personal links sent to one client: kept out of search engines
export const metadata: Metadata = { title: 'Votre espace', ...PRIVATE_PAGE };

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
