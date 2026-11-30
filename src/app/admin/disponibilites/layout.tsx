import ComingSoon from '@/components/admin/ComingSoon';
import { bookingLive } from '@/lib/features';

export const dynamic = 'force-dynamic';

// Greyed out on the live site until booking is switched on (see lib/features.ts)
export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <ComingSoon paused={!bookingLive()} title="Bientôt disponible"
            text="Ici, chacun indiquera ses jours de travail et ses absences, pour que les clients réservent en ligne. On le met en route très bientôt.">
            {children}
        </ComingSoon>
    );
}
