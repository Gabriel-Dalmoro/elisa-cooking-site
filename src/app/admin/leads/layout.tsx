import OwnerOnly from '@/components/admin/OwnerOnly';

// Elisa only: leads carry prices and contact details of people who aren't clients yet
export default function Layout({ children }: { children: React.ReactNode }) {
    return <OwnerOnly>{children}</OwnerOnly>;
}
