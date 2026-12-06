import { listSessions } from './db/sessions';
import { listClients } from './db/clients';
import { getSelectionsForWeek } from './db/selections';
import { listLinkSends } from './db/linkSends';
import { getMenu } from './db/menus';
import { addDaysIso } from './db/series';
import { refundsForSessions, listUnpaidRefunds } from './db/refunds';
import { getParisDateTimeInfo, getWeekStartForDate } from './dateUtils';
import { weekGuide } from './refunds/guide';
import { pendingRequests } from './db/booking';
import type { BookingSession } from './types/cooking-ops';

/**
 * « À faire » on the home page: the few things that need attention now, most urgent first,
 * worked out from what happened and what's coming — never a long list. Each one disappears by
 * itself once it's done.
 *
 * - after a session: add the receipts, then send the groceries refund;
 * - a client coming in the next days who hasn't chosen their dishes (or the link isn't sent);
 * - the menu not open yet for a week with sessions; next week's menu to prepare;
 * - dishes of the reheating guide still to check before a session;
 * - a refund sent days ago and not paid back.
 * A chef sees only what concerns their own sessions.
 */

export type TodoIcon = 'receipt' | 'send' | 'choice' | 'menu' | 'flame' | 'euro' | 'calendar';
export interface TodoItem {
    id: string;          // stable: « Plus tard » hides it until tomorrow
    urgency: number;     // 0–100
    icon: TodoIcon;
    title: string;
    detail: string;
    href: string;
    action: string;
}

const SLOT_END: Record<string, number> = { Matin: 13, 'Après-midi': 18 };
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const list = (names: string[]) => (names.length <= 2 ? names.join(' et ') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`);
const WEEKDAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const dayName = (iso: string) => WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()];

/** « aujourd'hui », « hier », « lundi » */
function when(iso: string, today: string): string {
    if (iso === today) return 'aujourd’hui';
    if (iso === addDaysIso(today, -1)) return 'hier';
    if (iso === addDaysIso(today, 1)) return 'demain';
    return dayName(iso);
}

/** Everything the rules need, read from the database (or made up in tests). */
export interface TodoInput {
    today: string;
    hour: number;                       // now, in Paris
    owner: boolean;
    sessions: BookingSession[];         // from 4 days ago to 3 days ahead
    names: Record<string, string>;      // clientId → name
    refunds: Record<string, { total: number; status: 'draft' | 'sent' | 'paid' }>;   // sessionId → refund
    unpaid: { id: string; sessionId: string | null; clientName: string; total: number; sentAt: string | null; createdAt: string }[];
    weeks: Record<string, { chosen: string[]; sends: Record<string, string>; open: boolean; label: string }>;
    guideToCheck: { week: string; count: number } | null;
    nextMenu: { week: string; label: string; open: boolean; hasDishes: boolean } | null;
    /** Booking requests waiting for Elisa's answer (the client was told « sous 24 h »). */
    requests?: { leadId: string; name: string; date: string; timeSlot: string; heldAt: string }[];
    nowMs?: number;
}

/** The rules: what needs attention, most urgent first. Pure (tested with made-up days). */
export function computeTodo(input: TodoInput): TodoItem[] {
    const { today, hour } = input;
    const nowMs = input.nowMs ?? Date.now();
    const nameOf = (s: BookingSession) => input.names[s.clientId] || s.clientName;
    const isOver = (s: BookingSession) => {
        if (s.dateIso < today) return true;
        if (s.dateIso > today) return false;
        const end = s.arrivalTime ? Number(s.arrivalTime.slice(0, 2)) + 3 : SLOT_END[s.timeSlot] ?? 18;
        return hour >= end;
    };
    const items: TodoItem[] = [];
    const sessions = input.sessions.filter(s => s.clientId);

    // ---- after the sessions (Elisa): receipts, then the refund
    if (input.owner) {
        const done = sessions.filter(isOver);
        const noTicket = done.filter(s => !input.refunds[s.id]);
        const toSend = done.filter(s => input.refunds[s.id]?.status === 'draft');
        if (noTicket.length) {
            const oldest = noTicket[0].dateIso;
            const one = noTicket.length === 1 ? noTicket[0] : null;
            items.push({
                id: `tickets:${noTicket.map(s => s.id).join(',')}`,
                urgency: oldest < today ? 95 : 90,
                icon: 'receipt',
                title: one ? `Ajouter le ticket de ${firstName(nameOf(one))}` : `Ajouter les tickets de ${list(noTicket.map(s => firstName(nameOf(s))))}`,
                detail: one ? `Séance ${when(one.dateIso, today)}${one.dateIso === today ? ` · ${one.timeSlot.toLowerCase()}` : ''}` : `${noTicket.length} séances depuis ${when(oldest, today)}`,
                href: one ? `/admin/remboursements?session=${encodeURIComponent(one.id)}` : '/admin/remboursements',
                action: one ? 'Ajouter' : 'Ouvrir'
            });
        }
        if (toSend.length) {
            const one = toSend.length === 1 ? toSend[0] : null;
            items.push({
                id: `send:${toSend.map(s => s.id).join(',')}`,
                urgency: 82,
                icon: 'send',
                title: one ? `Envoyer les courses à ${firstName(nameOf(one))}` : `Envoyer les courses à ${list(toSend.map(s => firstName(nameOf(s))))}`,
                detail: one ? `${input.refunds[one.id].total.toFixed(2).replace('.', ',')} € · le ticket est prêt` : `${toSend.length} demandes prêtes à envoyer`,
                href: one ? `/admin/remboursements?session=${encodeURIComponent(one.id)}` : '/admin/remboursements',
                action: 'Envoyer'
            });
        }
        for (const r of input.unpaid) {
            const days = Math.floor((nowMs - Date.parse(r.sentAt || r.createdAt)) / 86400000);
            items.push({
                id: `unpaid:${r.id}:${Math.floor(days / 3)}`,
                urgency: Math.min(70, 45 + days * 2),
                icon: 'euro',
                title: `Relancer ${firstName(r.clientName)}`,
                detail: `${r.total.toFixed(2).replace('.', ',')} € de courses, envoyé il y a ${days} jours`,
                href: r.sessionId ? `/admin/remboursements?session=${encodeURIComponent(r.sessionId)}` : '/admin/remboursements',
                action: 'Voir'
            });
        }
    }

    // ---- coming sessions without the client's choices
    const coming = sessions.filter(s => !isOver(s));
    const menuClosed = new Set<string>();
    for (const s of coming) {
        const weekStart = getWeekStartForDate(s.dateIso);
        const w = input.weeks[weekStart];
        if (!w || w.chosen.includes(s.clientId)) continue;
        if (!w.open) { menuClosed.add(weekStart); continue; }
        const daysTo = Math.round((Date.parse(`${s.dateIso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
        const sent = Boolean(w.sends[s.clientId]);
        items.push({
            id: `choice:${s.id}:${sent ? 'sent' : 'not'}`,
            urgency: (daysTo <= 1 ? 88 : daysTo === 2 ? 74 : 60) + (sent ? 0 : 4),
            icon: 'choice',
            title: `${firstName(nameOf(s))} n’a pas encore choisi ses plats`,
            detail: `Séance ${when(s.dateIso, today)} · ${s.timeSlot.toLowerCase()} · ${sent ? 'lien envoyé, pas de réponse' : 'lien pas encore envoyé'}`,
            href: '/admin/semaine',
            action: sent ? 'Relancer' : 'Envoyer le lien'
        });
    }
    if (input.owner) {
        // Booking requests: the client was promised an answer within 24 h
        for (const r of input.requests || []) {
            const hours = (nowMs - new Date(r.heldAt).getTime()) / 3600_000;
            items.push({
                id: `request:${r.leadId}:${r.date}:${r.timeSlot}`,
                urgency: hours >= 20 ? 99 : 92,
                icon: 'calendar',
                title: `Demande de réservation : ${r.name}`,
                detail: `${dayName(r.date)} ${r.date.split('-').reverse().slice(0, 2).join('/')} · ${r.timeSlot.toLowerCase()} · ${hours >= 20 ? 'à confirmer vite, promis sous 24 h' : 'à accepter ou refuser'}`,
                href: `/admin/leads?lead=${r.leadId}`,
                action: 'Répondre'
            });
        }
        for (const w of menuClosed) {
            items.push({
                id: `menu-open:${w}`,
                urgency: 86,
                icon: 'menu',
                title: 'Ouvrir le menu aux clients',
                detail: `${input.weeks[w].label} : des séances arrivent et les clients ne peuvent pas encore choisir`,
                href: '/admin/recettes',
                action: 'Ouvrir'
            });
        }
        if (input.guideToCheck?.count) {
            const { week, count } = input.guideToCheck;
            items.push({
                id: `guide:${week}:${count}`,
                urgency: 58,
                icon: 'flame',
                title: `${count} plat${count > 1 ? 's' : ''} à vérifier dans le guide de réchauffage`,
                detail: 'Pour l’envoyer avec les courses après les séances',
                href: `/admin/guide?week=${week}`,
                action: 'Vérifier'
            });
        }
        const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = Sunday
        const n = input.nextMenu;
        if (n && !n.open && !menuClosed.has(n.week) && (weekday >= 3 || weekday === 0)) {
            items.push({
                id: `next-menu:${n.week}:${n.hasDishes ? 'draft' : 'empty'}`,
                urgency: weekday >= 5 || weekday === 0 ? 66 : 42,
                icon: 'menu',
                title: n.hasDishes ? 'Ouvrir le menu de la semaine prochaine' : 'Préparer le menu de la semaine prochaine',
                detail: n.label,
                href: '/admin/recettes',
                action: n.hasDishes ? 'Ouvrir' : 'Préparer'
            });
        }
    }
    return items.sort((a, b) => b.urgency - a.urgency);
}

/** Reads what the rules need, then applies them. A chef sees only their own sessions. */
export async function buildTodo(opts: { owner: boolean; chefId?: string }): Promise<TodoItem[]> {
    const now = getParisDateTimeInfo(new Date());
    const today = now.isoDate;
    const sessions = (await listSessions(addDaysIso(today, -4), addDaysIso(today, 3), opts.owner ? undefined : opts.chefId)).filter(s => s.clientId);
    const clients = await listClients();
    const names = Object.fromEntries(clients.map(c => [c.id, c.name]));

    const weekStarts = [...new Set(sessions.filter(s => s.dateIso >= today).map(s => getWeekStartForDate(s.dateIso)))];
    const weeks = Object.fromEntries(await Promise.all(weekStarts.map(async w => {
        const [selections, sends, menu] = await Promise.all([getSelectionsForWeek(w), listLinkSends(w), getMenu(w)]);
        return [w, { chosen: selections.filter(x => x.selectedDishIds.length || x.customDish).map(x => x.clientId), sends, open: menu.status === 'open', label: menu.weekLabel }] as const;
    })));

    let refunds: TodoInput['refunds'] = {};
    let unpaid: TodoInput['unpaid'] = [];
    let guideToCheck: TodoInput['guideToCheck'] = null;
    let nextMenu: TodoInput['nextMenu'] = null;
    let requests: TodoInput['requests'] = [];
    if (opts.owner) {
        const past = sessions.filter(s => s.dateIso <= today);
        [refunds, unpaid] = await Promise.all([refundsForSessions(past.map(s => s.id)), listUnpaidRefunds(3)]);
        const soon = sessions.filter(s => s.dateIso >= today && s.dateIso <= addDaysIso(today, 2));
        if (soon.length) {
            const week = getWeekStartForDate(soon[0].dateIso);
            const guide = await weekGuide(week).catch(() => null);
            guideToCheck = { week, count: guide?.dishes.filter(d => d.source === 'template').length || 0 };
        }
        const next = getWeekStartForDate(addDaysIso(today, 7));
        const menu = await getMenu(next);
        nextMenu = { week: next, label: menu.weekLabel, open: menu.status === 'open', hasDishes: menu.recipes.length > 0 };
        requests = await pendingRequests().catch(() => []);
    }
    return computeTodo({ today, hour: now.hour, owner: opts.owner, sessions, names, refunds, unpaid, weeks, guideToCheck, nextMenu, requests });
}
