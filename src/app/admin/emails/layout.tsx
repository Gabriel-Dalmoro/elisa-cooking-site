import OwnerOnly from '@/components/admin/OwnerOnly';
import ComingSoon from '@/components/admin/ComingSoon';
import { mailLive } from '@/lib/features';

export const dynamic = 'force-dynamic';

// Elisa only: her Gmail connection and every e-mail sent to her clients.
// « Bientôt » on the live site until the Google setup is done (see lib/features.ts).
export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <OwnerOnly>
            <ComingSoon paused={!mailLive()}
                text="Bientôt, l’app enverra vos e-mails (remboursements, menus…) directement depuis votre Gmail, et vous verrez ici tout ce qui est parti.">
                {children}
            </ComingSoon>
        </OwnerOnly>
    );
}
