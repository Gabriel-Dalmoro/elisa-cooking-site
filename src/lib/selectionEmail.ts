import { BookingSession, ClientProfile, ClientSelection, WeeklyMenuData } from './types/cooking-ops';
import { getWeekBoundsForStart } from './dateUtils';
import { listSessions } from './db/sessions';
import { ensureSeriesSessions } from './db/series';
import { chosenVersion } from './diets';
import { alignSelectionToMenu } from './chosenDishes';
import { withClientCounts } from './clientCounts';
import { getStaffMember } from './db/staff';
import { isTestEnvironment } from './testMode';
import { brandEmail, emailBox, emailButton, emailSection } from './brand/email';
import { BRAND } from './brand/tokens';
import { appMailReady } from './mail/appMail';
import { sendMail } from './mail/outbox';

/**
 * Email to Elisa when a client sends their dish choices. For a chef's client: to the chef, Elisa in copy.
 *
 * Sent from the connected Gmail through the app's outbox when e-mail is on (appMailReady), else
 * through the old n8n webhook N8N_SELECTION_WEBHOOK_URL ({ to, subject, html, text }).
 * A failure never blocks the client.
 */

const DEFAULT_RECIPIENT = 'contactchefelisa@gmail.com';

const esc = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const nl2br = (value: string) => esc(value).replace(/\n/g, '<br>');

function sessionLabel(s: BookingSession): string {
    const date = s.dateIso.split('-').reverse().join('/');
    return `${s.dayName} ${date} — ${s.timeSlot} · ${s.dishCount} plats · ${s.personCount} pers.`;
}

// The brand frame shared by every e-mail (lib/brand/email.ts)
const section = emailSection;
const button = (href: string, label: string, i = 0) => emailButton(href, label, i === 0 ? 'primary' : 'secondary');

export function buildSelectionEmail(input: {
    client: ClientProfile;
    selection: ClientSelection;
    menu: WeeklyMenuData;
    sessions: BookingSession[];
    baseUrl: string;
}): { subject: string; html: string; text: string } {
    const { client, menu, sessions, baseUrl } = input;
    const selection = alignSelectionToMenu(input.selection, menu.recipes);
    const dishes = selection.selectedDishIds.map((id, i) => ({
        name: (() => {
            const dish = menu.recipes.find(d => d.id === id);
            return (dish && chosenVersion(dish, selection.variantIds?.[id]).name) || selection.selectedDishNames[i] || id;
        })(),
        note: selection.dishNotes[id] || ''
    }));
    const total = dishes.length + (selection.customDish ? 1 : 0);
    const added = selection.allergiesAdded;
    const allergies = selection.allergiesAtSubmission;

    const subject = `${added.length > 0 ? '⚠️ ' : ''}${client.name} a choisi ses plats — ${menu.weekLabel}`;

    const dishRows = dishes.map((d, i) => `
        <div style="padding:10px 0;border-bottom:1px solid #f5f5f4;font-family:${BRAND.cssSans};">
            <span style="color:#E1567A;font-weight:700;">${i + 1}.</span>
            <span style="font-family:${BRAND.cssSerif};font-weight:600;font-size:16px;color:#1c1917;">${esc(d.name)}</span>
            ${d.note ? `<div style="font-size:13px;color:#78716c;font-style:italic;margin:4px 0 0 18px;">« ${esc(d.note)} »</div>` : ''}
        </div>`).join('');

    const customRow = selection.customDish
        ? `<div style="margin-top:10px;padding:12px 14px;background:#fff1f4;border:1px dashed #E1567A;border-radius:12px;">
                <div style="font-size:11px;font-weight:700;color:#E1567A;text-transform:uppercase;letter-spacing:1px;">${dishes.length + 1}. Plat sur mesure demandé</div>
                <div style="font-weight:600;color:#1c1917;margin-top:4px;">${nl2br(selection.customDish)}</div>
                ${selection.customDishFrom ? `<div style="font-size:12px;color:#78716c;margin-top:4px;">Repris du menu de la ${esc(getWeekBoundsForStart(selection.customDishFrom).weekLabel.toLowerCase())} : votre recette a été recopiée sur sa fiche cuisine.</div>` : ''}
           </div>`
        : '';

    const allergyBody = `
        ${allergies.length > 0
            ? allergies.map(a => `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;${added.includes(a) ? 'background:#dc2626;color:#ffffff;' : 'background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;'}">⚠️ ${esc(a)}${added.includes(a) ? ' (nouvelle)' : ''}</span>`).join('')
            : '<div style="color:#a8a29e;font-size:13px;">Aucune allergie enregistrée</div>'}
        ${added.length > 0 ? `<div style="margin-top:6px;font-size:13px;color:#b91c1c;font-weight:700;">Le client a ajouté lui-même : ${esc(added.join(', '))}</div>` : ''}
        ${client.dislikes ? `<div style="margin-top:6px;font-size:13px;color:#57534e;">N'aime pas : ${esc(client.dislikes)}</div>` : ''}`;

    const practical = [
        client.phone && `📞 ${esc(client.phone)}`,
        client.email && `✉️ ${esc(client.email)}`,
        client.address && `📍 ${esc(client.address)}`,
        client.accessCode && `🔑 Code d'accès : ${esc(client.accessCode)}`,
        client.notes && `🍳 ${nl2br(client.notes)}`
    ].filter(Boolean).map(line => `<div style="font-size:13px;color:#44403c;padding:3px 0;">${line}</div>`).join('');

    const sessionBody = sessions.length > 0
        ? sessions.map(s => `<div style="font-size:14px;font-weight:600;color:#1c1917;padding:3px 0;">📅 ${esc(sessionLabel(s))}</div>`).join('')
        : `<div style="font-size:13px;color:#b45309;">Aucune séance trouvée cette semaine dans le planning (formule : ${client.defaultDishCount} plats · ${client.personCount} pers.).</div>`;

    const buttons = [
        ...sessions.map((s, i) => button(`${baseUrl}/admin/cuisine/${encodeURIComponent(s.id)}`, sessions.length > 1 ? `Fiche cuisine (${s.dayName})` : 'Ouvrir la fiche cuisine', i)),
        button(`${baseUrl}/admin/semaine`, 'Voir le planning', 1)
    ].join('');

    const html = brandEmail({
        preheader: `${total} plat${total > 1 ? 's' : ''} choisis pour la ${menu.weekLabel.toLowerCase()}`,
        kind: 'Nouveaux choix reçus',
        title: client.name,
        subtitle: `${menu.weekLabel} · ${total} plat${total > 1 ? 's' : ''} · ${client.personCount} pers.`,
        rows: [
            section('Séance', sessionBody),
            section(`Plats choisis (${total})`, dishRows + customRow),
            selection.generalNote ? section('Message du client', emailBox(nl2br(selection.generalNote))) : '',
            section('Allergies & préférences', allergyBody),
            practical ? section('Infos pratiques', practical) : '',
            `<tr><td style="padding:24px 32px 0 32px;">${buttons}</td></tr>`
        ].join(''),
        footer: `Envoyé automatiquement le ${esc(new Date(selection.submittedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' }))}.`
    });

    const text = [
        `${client.name} — ${menu.weekLabel}`,
        '',
        'Séance :',
        ...(sessions.length > 0 ? sessions.map(s => `- ${sessionLabel(s)}`) : ['- aucune séance trouvée cette semaine']),
        '',
        `Plats choisis (${total}) :`,
        ...dishes.map((d, i) => `${i + 1}. ${d.name}${d.note ? ` — « ${d.note} »` : ''}`),
        ...(selection.customDish
            ? [`${dishes.length + 1}. SUR MESURE : ${selection.customDish}${selection.customDishFrom ? ` (repris du menu de la ${getWeekBoundsForStart(selection.customDishFrom).weekLabel.toLowerCase()})` : ''}`]
            : []),
        ...(selection.generalNote ? ['', `Message : ${selection.generalNote}`] : []),
        '',
        `Allergies : ${allergies.length > 0 ? allergies.join(', ') : 'aucune'}${added.length > 0 ? ` (ajoutées par le client : ${added.join(', ')})` : ''}`,
        ...(client.dislikes ? [`N'aime pas : ${client.dislikes}`] : []),
        '',
        `Planning : ${baseUrl}/admin/semaine`
    ].join('\n');

    return { subject, html, text };
}

export async function sendSelectionEmail(input: {
    client: ClientProfile;
    selection: ClientSelection;
    menu: WeeklyMenuData;
    baseUrl: string;
}): Promise<void> {
    const webhookUrl = process.env.N8N_SELECTION_WEBHOOK_URL;
    const viaApp = await appMailReady();
    if (!viaApp && isTestEnvironment()) {
        console.warn('[Selection email] test mode: no email sent');
        return;
    }
    if (!viaApp && !webhookUrl) {
        console.warn('[Selection email] no Gmail connected and N8N_SELECTION_WEBHOOK_URL not set: no email sent');
        return;
    }

    try {
        const { startIso, endIso } = getWeekBoundsForStart(input.selection.weekStart);
        // A recurring client's session may not be created yet if nobody opened that week
        await ensureSeriesSessions(endIso, [input.client]).catch(() => undefined);
        const sessions = (await listSessions(startIso, endIso))
            .filter(s => s.clientId === input.client.id)
            .map(s => withClientCounts(s, input.client));
        const email = buildSelectionEmail({ ...input, sessions });

        // A chef's client: the chef prepares it, Elisa stays in the loop
        const elisa = process.env.SELECTION_NOTIFY_EMAIL || DEFAULT_RECIPIENT;
        const chef = input.client.chefId ? await getStaffMember(input.client.chefId).catch(() => null) : null;
        const chefEmail = chef && chef.active && chef.email ? chef.email : null;
        const to = chefEmail ? `${chefEmail}, ${elisa}` : elisa;
        if (chef) email.subject = `[${chef.displayName.split(/\s+/)[0] || 'Chef'}] ${email.subject}`;

        if (viaApp) {
            // From the connected Gmail, saved in the outbox (E-mails page), retried by itself
            await sendMail({
                kind: 'menu_choice', relatedId: input.client.id,
                to: chefEmail ? [chefEmail, elisa] : elisa,
                replyTo: input.client.email || undefined,
                subject: email.subject, html: email.html, text: email.text
            });
            return;
        }

        const res = await fetch(webhookUrl!, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to, ...email }),
            signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) console.error(`[Selection email] Webhook answered ${res.status}`);
    } catch (error) {
        console.error('[Selection email] Could not send:', error);
    }
}
