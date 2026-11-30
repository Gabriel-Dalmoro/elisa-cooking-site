import OwnerOnly from '@/components/admin/OwnerOnly';
import ComingSoon from '@/components/admin/ComingSoon';
import { bookingLive } from '@/lib/features';

export const dynamic = 'force-dynamic';

// Elisa only: leads carry prices and contact details of people who aren't clients yet.
// Greyed out on the live site until booking is switched on (see lib/features.ts).
export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <OwnerOnly>
            <ComingSoon paused={!bookingLive()} title="Bientôt disponible"
                text="Ici arriveront les demandes du simulateur et les créneaux réservés par vos clients. On le met en route très bientôt.">
                {children}
            </ComingSoon>
        </OwnerOnly>
    );
}
