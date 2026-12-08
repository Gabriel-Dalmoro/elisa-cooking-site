import Link from 'next/link';
import { ArrowRight, CalendarDays, CheckCircle2, Heart, Lock, Utensils } from 'lucide-react';
import Frame, { Card, Label, buttonClass } from '@/components/espace/Frame';
import RateButtons from '@/components/espace/RateButtons';
import { firstName, requireClient } from '@/lib/clientSpace/guard';
import { clientMenuPayload } from '@/lib/clientSpace/menu';
import { cookedWeeks, listRatings, upcomingSessions, weekToRate } from '@/lib/clientSpace/dishes';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mon espace' };

type Week = {
    weekStart: string; weekLabel: string; when: string; dishCount: number; dishes: { name: string }[];
    existingSelection: { selectedDishNames: string[]; customDish: string; submittedAt?: string } | null;
};

/**
 * « Mon espace », home: ONE next step that follows the week (choose → it's sent → rate), then the
 * next session. Everything else is one tap away in the tab bar.
 */
export default async function EspaceHome() {
    const me = await requireClient('/espace');
    const { client } = me;
    const [menu, weeks, ratings, sessions] = await Promise.all([
        clientMenuPayload(client).catch(() => null),
        cookedWeeks(client.id).catch(() => []),
        listRatings(client.id),
        upcomingSessions(client.id, 1)
    ]);
    const body = (menu?.body || {}) as { state?: string; weekLabel?: string | null; weeks?: Week[]; client?: { cook: string } };
    const cook = body.client?.cook || 'Elisa';
    const open = body.state === 'open' ? body.weeks || [] : [];
    const toChoose = open.filter(w => !w.existingSelection);
    const sent = open.filter(w => w.existingSelection);
    const rate = weekToRate(weeks, ratings);
    const next = sessions[0];
    const count = (w: Week) => Math.min(w.dishCount || client.defaultDishCount, w.dishes.length || 99);

    return (
        <Frame initial={firstName(client.name).charAt(0).toUpperCase()} preview={me.preview}>
            <h1 className="font-serif text-[30px] font-semibold leading-tight px-1 pt-1">Bonjour {firstName(client.name)}</h1>

            {/* The one next step */}
            {toChoose.length > 0 && (
                <Card tone="rose" className="flex flex-col gap-3">
                    <Label tone="rose">{toChoose[0].when} · à choisir</Label>
                    <h2 className="font-serif text-[24px] font-semibold leading-snug">Choisissez vos {count(toChoose[0])} plats</h2>
                    <p className="text-[15px] text-stone-600 leading-relaxed">
                        {toChoose[0].weekLabel}. {toChoose[0].dishes.length} plats au menu, cuisinés chez vous par {cook}.
                    </p>
                    <Link href={`/espace/choisir?semaine=${toChoose[0].weekStart}`} className={`${buttonClass} mt-1`}>Choisir mes plats <ArrowRight className="w-5 h-5" /></Link>
                    {toChoose.length > 1 && <p className="text-[13px] text-stone-500 text-center">Le menu de la {toChoose[1].weekLabel.toLowerCase()} est aussi ouvert.</p>}
                </Card>
            )}

            {sent.map(w => (
                <Card key={w.weekStart} tone="green" className="flex flex-col gap-3">
                    <Label tone="green">{w.when} · envoyé</Label>
                    <h2 className="font-serif text-[22px] font-semibold leading-snug flex items-center gap-2"><CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />Vos plats sont choisis</h2>
                    <ul className="flex flex-col gap-1.5 text-[15px]">
                        {w.existingSelection!.selectedDishNames.filter(Boolean).map((n, i) => <li key={i} className="flex gap-2"><span className="text-emerald-600 font-bold">✓</span>{n}</li>)}
                        {w.existingSelection!.customDish && <li className="flex gap-2"><span className="text-[#C94567] font-bold">✎</span>{w.existingSelection!.customDish}</li>}
                    </ul>
                    <p className="text-[13px] text-stone-500 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" />{w.weekLabel} · {cook} a bien reçu vos choix.</p>
                </Card>
            ))}

            {open.length === 0 && (
                <Card className="flex flex-col gap-2">
                    <Label>{body.state === 'closed' ? 'Choix clôturés' : 'Menu de la semaine'}</Label>
                    <h2 className="font-serif text-[22px] font-semibold leading-snug flex items-center gap-2">
                        <Utensils className="w-5 h-5 text-[#C94567] shrink-0" />
                        {body.state === 'closed' ? 'Les choix sont fermés' : 'Le menu arrive bientôt'}
                    </h2>
                    <p className="text-[15px] text-stone-600 leading-relaxed">
                        {body.state === 'closed'
                            ? `Les choix pour la ${(body.weekLabel || 'semaine').toLowerCase()} sont fermés.`
                            : `${cook} prépare le menu. Vous recevrez un message dès qu’il est prêt.`}
                    </p>
                </Card>
            )}

            {/* After the session: one tap per dish */}
            {rate && (
                <Card className="flex flex-col gap-3">
                    <Label>{rate.label}</Label>
                    <h2 className="font-serif text-[22px] font-semibold leading-snug">Comment c’était ?</h2>
                    <p className="text-[15px] text-stone-600">Vos coups de cœur aident {cook} à composer vos prochains menus.</p>
                    <ul className="flex flex-col divide-y divide-stone-100">
                        {rate.dishes.map(d => (
                            <li key={d.key} className="py-3 flex flex-col gap-2">
                                <span className="font-semibold text-[16px] leading-snug">{d.name}</span>
                                <RateButtons dishName={d.name} initial={ratings.get(d.key) || null} />
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {next && (
                <Card className="flex items-center gap-4">
                    <span className="w-12 h-12 rounded-2xl bg-rose-50 text-[#C94567] flex items-center justify-center shrink-0"><CalendarDays className="w-6 h-6" /></span>
                    <div className="min-w-0">
                        <Label>Prochaine séance</Label>
                        <p className="font-serif text-[19px] font-semibold leading-snug mt-0.5">{next.label}</p>
                        <p className="text-[14px] text-stone-600">{next.arrival ? `Arrivée vers ${next.arrival}` : `Plutôt ${next.slot}`}</p>
                    </div>
                </Card>
            )}

            {weeks.length > 0 && (
                <Link href="/espace/plats" className="bg-white border border-stone-200 rounded-3xl px-5 py-4 flex items-center gap-3 hover:border-stone-300">
                    <Heart className="w-5 h-5 text-[#C94567] shrink-0" />
                    <span className="flex-1 font-semibold text-[15px]">Tous mes plats et coups de cœur</span>
                    <ArrowRight className="w-5 h-5 text-stone-400" />
                </Link>
            )}
        </Frame>
    );
}
