import { CalendarDays, MessageCircle } from 'lucide-react';
import Frame, { Card, Label } from '@/components/espace/Frame';
import DietCard from '@/components/espace/DietCard';
import LogoutButton from '@/components/espace/LogoutButton';
import { firstName, requireClient } from '@/lib/clientSpace/guard';
import { upcomingSessions } from '@/lib/clientSpace/dishes';
import { toPublicClient } from '@/lib/clientSpace/menu';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mon compte' };

const WHATSAPP = 'https://wa.me/33769420075';

export default async function ComptePage() {
    const me = await requireClient('/espace/compte');
    const { client } = me;
    const [sessions, pub] = await Promise.all([upcomingSessions(client.id, 4), toPublicClient(client)]);
    const msg = (label: string) => `${WHATSAPP}?text=${encodeURIComponent(`Bonjour, c’est ${client.name}. Je voudrais déplacer ou annuler ma séance du ${label.toLowerCase()}.`)}`;

    return (
        <Frame initial={firstName(client.name).charAt(0).toUpperCase()} preview={me.preview}>
            <div className="px-1 flex flex-col gap-1">
                <h1 className="font-serif text-[30px] font-semibold leading-tight">{client.name}</h1>
                <p className="text-[15px] text-stone-600">{client.defaultDishCount} plats par séance · {client.personCount} personne{client.personCount > 1 ? 's' : ''}{me.email ? ` · ${me.email}` : ''}</p>
            </div>

            <Card className="flex flex-col gap-3">
                <Label>Mes prochaines séances</Label>
                {sessions.length === 0 && <p className="text-[15px] text-stone-600">Aucune séance prévue pour le moment.</p>}
                <ul className="flex flex-col divide-y divide-stone-100">
                    {sessions.map(s => (
                        <li key={s.date} className="py-3 flex items-center gap-3">
                            <CalendarDays className="w-5 h-5 text-[#C94567] shrink-0" />
                            <span className="flex-1 min-w-0">
                                <span className="block font-semibold text-[16px]">{s.label}</span>
                                <span className="block text-[14px] text-stone-600">{s.arrival ? `Arrivée vers ${s.arrival}` : `Plutôt ${s.slot}`}</span>
                            </span>
                            <a href={msg(s.label)} target="_blank" rel="noopener noreferrer" className="h-11 px-3 rounded-full border border-stone-300 text-[13px] font-semibold flex items-center whitespace-nowrap">Déplacer</a>
                        </li>
                    ))}
                </ul>
                <a href={`${WHATSAPP}?text=${encodeURIComponent(`Bonjour, c’est ${client.name}.`)}`} target="_blank" rel="noopener noreferrer"
                    className="h-12 rounded-full bg-[#25D366] text-white font-bold text-[15px] flex items-center justify-center gap-2"><MessageCircle className="w-5 h-5" />Écrire sur WhatsApp</a>
                <p className="text-[13px] text-stone-500 text-center">L’équipe vous répond sous 24 h.</p>
            </Card>

            <DietCard allergies={client.allergies} dislikes={client.dislikes || ''} cook={pub.cook} />

            <LogoutButton />
        </Frame>
    );
}
