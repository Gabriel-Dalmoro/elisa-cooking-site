import OwnerOnly from '@/components/admin/OwnerOnly';
import { NO_INDEX } from '@/lib/seo';

export const metadata = NO_INDEX;

// Elisa only: chefs are sent back to the admin home
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
