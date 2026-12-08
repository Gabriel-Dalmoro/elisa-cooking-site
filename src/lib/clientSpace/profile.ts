import { updateClient } from '../db/clients';
import { getStaffMember } from '../db/staff';
import { brandEmail, emailParagraphs } from '../brand/email';
import { isTestEnvironment } from '../testMode';
import { DEFAULT_RECIPIENT } from '../selectionEmail';
import type { ClientProfile } from '../types/cooking-ops';

/**
 * « Mon compte »: the client edits their allergies and dislikes. Same safety rule as the menu
 * link: an allergy can be ADDED, never removed by the client (removing one goes through the chef).
 * A new allergy is e-mailed to the chef (and Elisa) right away, like a choice of dishes.
 */
export async function saveDiet(client: ClientProfile, body: { allergies?: unknown; dislikes?: unknown }, dryRun: boolean) {
    const requested = Array.isArray(body.allergies)
        ? body.allergies.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).map(a => a.trim().slice(0, 100))
        : [];
    const added = [...new Set(requested.filter(a => !client.allergies.includes(a)))].slice(0, 30);
    const allergies = [...client.allergies, ...added];
    const dislikes = typeof body.dislikes === 'string' ? body.dislikes.trim().slice(0, 500) : (client.dislikes || '');
    const dislikesChanged = dislikes !== (client.dislikes || '').trim();
    if (dryRun || (!added.length && !dislikesChanged)) return { allergies, dislikes, added };
    await updateClient(client.id, { ...(added.length ? { allergies } : {}), ...(dislikesChanged ? { dislikes } : {}) });
    if (added.length || dislikesChanged) await tellTheChef(client, added, dislikesChanged ? dislikes : null);
    return { allergies, dislikes, added };
}

/** Same delivery as the dish choices (n8n webhook). Never blocks the client. */
async function tellTheChef(client: ClientProfile, added: string[], dislikes: string | null) {
    const webhookUrl = process.env.N8N_SELECTION_WEBHOOK_URL;
    if (isTestEnvironment() || !webhookUrl) return;
    try {
        const elisa = process.env.SELECTION_NOTIFY_EMAIL || DEFAULT_RECIPIENT;
        const chef = client.chefId ? await getStaffMember(client.chefId).catch(() => null) : null;
        const to = chef?.active && chef.email ? `${chef.email}, ${elisa}` : elisa;
        const lines = [
            `${client.name} a mis à jour son profil depuis « Mon espace ».`,
            added.length ? `⚠️ Nouvelle(s) allergie(s) : ${added.join(', ')}` : '',
            dislikes !== null ? `À éviter : ${dislikes || '(rien)'}` : '',
            `Allergies enregistrées : ${[...client.allergies, ...added].join(', ') || 'aucune'}`
        ].filter(Boolean).join('\n\n');
        const subject = `${added.length ? '⚠️ Allergie ajoutée' : 'Profil mis à jour'} : ${client.name}`;
        const html = brandEmail({
            preheader: lines.split('\n')[0], kind: 'Mon espace', title: subject,
            rows: `<tr><td style="padding:18px 32px 24px 32px;">${emailParagraphs(lines)}</td></tr>`
        });
        const res = await fetch(webhookUrl, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to, subject, html, text: lines }), signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) console.error(`[espace profile] webhook answered ${res.status}`);
    } catch (e) {
        console.error('[espace profile] could not notify', e);
    }
}
