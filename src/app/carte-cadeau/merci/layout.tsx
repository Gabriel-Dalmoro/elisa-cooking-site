import type { Metadata } from 'next';
import { PRIVATE_PAGE } from '@/lib/seo';

// Thank-you page after paying: not for search engines, and not a copy of the gift card page
export const metadata: Metadata = {
    title: { absolute: 'Merci pour votre commande | Elisa Batch Cooking' },
    alternates: { canonical: null },
    ...PRIVATE_PAGE,
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
