import OwnerOnly from '@/components/admin/OwnerOnly';

// Elisa only: her Gmail connection and every e-mail sent to her clients
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
