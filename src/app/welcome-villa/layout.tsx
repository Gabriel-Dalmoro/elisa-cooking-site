import type { Metadata } from 'next';
import { PRIVATE_PAGE } from '@/lib/seo';
import OwnerOnly from '@/components/admin/OwnerOnly';

export const metadata: Metadata = { title: 'Welcome villa', ...PRIVATE_PAGE };

// Elisa only: chefs are sent back to the admin home
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
