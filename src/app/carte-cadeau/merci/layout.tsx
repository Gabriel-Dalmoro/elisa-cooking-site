import { NO_INDEX } from '@/lib/seo';

// A purchase confirmation: nothing to show in search results
export const metadata = { title: 'Merci pour votre commande', ...NO_INDEX };

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
