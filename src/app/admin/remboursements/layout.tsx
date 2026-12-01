import OwnerOnly from '@/components/admin/OwnerOnly';

// Elisa only: her bank details and what each client owes
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
