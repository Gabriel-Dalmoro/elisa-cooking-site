import { redirect } from 'next/navigation';
import { getCurrentClient, type CurrentClient } from './auth';

/** For the signed-in screens: the client, or off to the sign-in page (and back here after). */
export async function requireClient(here: string): Promise<CurrentClient> {
    const me = await getCurrentClient();
    if (!me) redirect(`/espace/connexion?next=${encodeURIComponent(here)}`);
    return me;
}

export const firstName = (name: string) => name.split(/\s+/)[0] || name;
