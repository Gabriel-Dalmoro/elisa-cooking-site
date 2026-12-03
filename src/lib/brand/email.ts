import { BRAND } from './tokens';

/**
 * The frame of every e-mail the app sends, so it looks like the website: the logo and « Elisa
 * Batch Cooking » on the cream background, a white card with round corners, titles in Playfair
 * Display, text in Geist (with fallbacks for mail apps without web fonts), rose buttons.
 * E-mail HTML: tables and inline styles only (what Gmail, Outlook and phones all read).
 */

const c = BRAND.colors;
export const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
export const nl2br = (s: string) => esc(s).replace(/\n/g, '<br>');

/** Plain text as paragraphs (blank line = new paragraph). */
export function emailParagraphs(text: string): string {
    return text.trim().split(/\n{2,}/).map(p => `<p style="margin:0 0 14px;font-family:${BRAND.cssSans};font-size:15px;line-height:1.65;color:${c.body};">${nl2br(p)}</p>`).join('');
}

/** A small uppercase label and its content (like the admin's sections). */
export function emailSection(title: string, body: string): string {
    return `<tr><td style="padding:22px 32px 0 32px;">
        <div style="font-family:${BRAND.cssSans};font-size:11px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;color:${c.muted};margin-bottom:8px;">${esc(title)}</div>
        ${body}
    </td></tr>`;
}

export function emailButton(href: string, label: string, variant: 'primary' | 'secondary' = 'primary'): string {
    const style = variant === 'primary'
        ? `background:${c.rose};color:#ffffff;border:1px solid ${c.rose};`
        : `background:#ffffff;color:${c.ink};border:1px solid ${c.line};`;
    return `<a href="${esc(href)}" style="display:inline-block;${style}text-decoration:none;font-family:${BRAND.cssSans};font-weight:600;font-size:14px;padding:11px 20px;border-radius:999px;margin:0 6px 8px 0;">${esc(label)}</a>`;
}

/** A soft box inside the card (cream, or rose for what matters). */
export function emailBox(inner: string, tone: 'cream' | 'rose' = 'cream'): string {
    const bg = tone === 'rose' ? c.roseSoft : c.cream;
    const border = tone === 'rose' ? c.roseLine : c.line;
    return `<div style="background:${bg};border:1px solid ${border};border-radius:16px;padding:14px 16px;font-family:${BRAND.cssSans};font-size:14px;line-height:1.6;color:${c.body};">${inner}</div>`;
}

export interface BrandEmail {
    preheader?: string;      // the grey line shown after the subject in the inbox
    kind?: string;           // small rose label above the title (« Nouveaux choix reçus »)
    title?: string;          // Playfair title
    subtitle?: string;
    rows: string;            // <tr>…</tr> (emailSection…) or use `body` for simple text
    footer?: string;         // small grey line at the bottom
}

export function brandEmail(e: BrandEmail): string {
    const logo = `${BRAND.siteUrl}${BRAND.logoPath}`;
    const head = e.title || e.kind ? `<tr><td style="padding:28px 32px 4px 32px;">
        ${e.kind ? `<div style="font-family:${BRAND.cssSans};font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:${c.rose};margin-bottom:6px;">${esc(e.kind)}</div>` : ''}
        ${e.title ? `<div style="font-family:${BRAND.cssSerif};font-size:26px;font-weight:600;line-height:1.25;color:${c.ink};">${esc(e.title)}</div>` : ''}
        ${e.subtitle ? `<div style="font-family:${BRAND.cssSans};font-size:14px;color:${c.muted};margin-top:4px;">${esc(e.subtitle)}</div>` : ''}
    </td></tr>` : '';
    return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light only"><title>${esc(e.title || BRAND.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,600;1,400&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${c.cream};">
${e.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(e.preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.cream};padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
    <tr><td style="padding:0 8px 18px 8px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="vertical-align:middle;"><img src="${logo}" width="36" height="36" alt="" style="display:block;border:0;border-radius:10px;"></td>
            <td style="vertical-align:middle;padding-left:10px;font-family:${BRAND.cssSans};font-size:17px;font-weight:700;color:${c.ink};">${esc(BRAND.nameParts[0])} <span style="color:${c.rose};">${esc(BRAND.nameParts[1])}</span></td>
        </tr></table>
    </td></tr>
    <tr><td>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${c.line};border-radius:24px;">
            ${head}
            ${e.rows}
            <tr><td style="height:28px;line-height:28px;font-size:0;">&nbsp;</td></tr>
        </table>
    </td></tr>
    <tr><td style="padding:16px 8px 0 8px;font-family:${BRAND.cssSans};font-size:12px;line-height:1.5;color:${c.faint};text-align:center;">
        ${e.footer ? `${e.footer}<br>` : ''}${esc(BRAND.name)} · <a href="${BRAND.siteUrl}" style="color:${c.faint};text-decoration:underline;">${esc(BRAND.site)}</a>
    </td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

/** The simplest e-mail: some text in the card (e.g. a message written by Elisa). */
export function brandTextEmail(text: string, o: Omit<BrandEmail, 'rows'> = {}): string {
    return brandEmail({ ...o, rows: `<tr><td style="padding:${o.title || o.kind ? '18px' : '30px'} 32px 0 32px;">${emailParagraphs(text)}</td></tr>` });
}
