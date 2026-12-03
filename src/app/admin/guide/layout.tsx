import OwnerOnly from '@/components/admin/OwnerOnly';

// Elisa only: the reheating guide sent to her clients
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
