import { readFileSync } from 'fs';
import path from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from 'pdf-lib';
import { BRAND } from './tokens';
import { LOGO_JPEG_BASE64 } from '../refunds/logo';

/**
 * Building blocks for every PDF the app makes, so they all look like the website: Playfair Display
 * titles, Geist text, the rose, warm greys, white cards with round corners, small uppercase labels,
 * the logo and name at the top, a quiet footer.
 */

export const A4: [number, number] = [595.28, 841.89];
export const M = 46;                    // page margin
export const W = A4[0] - 2 * M;         // text width

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const C = Object.fromEntries(Object.entries(BRAND.colors).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof BRAND.colors, RGB>;

export interface Fonts { serif: PDFFont; serifBold: PDFFont; serifItalic: PDFFont; sans: PDFFont; sansMedium: PDFFont; sansSemi: PDFFont; sansBold: PDFFont }

const fontCache = new Map<string, Buffer>();
function fontBytes(file: string): Buffer {
    let b = fontCache.get(file);
    if (!b) {
        b = readFileSync(path.join(process.cwd(), 'public', 'fonts', file));
        fontCache.set(file, b);
    }
    return b;
}

/**
 * pdf-lib reads an image from the start of its memory block, ignoring where the bytes really begin
 * (a Buffer can share a bigger block, as on Vercel) → « SOI not found in JPEG ». Always hand it its own copy.
 */
export const ownBytes = (b: Uint8Array): Uint8Array => Uint8Array.from(b);

/** A new PDF with the brand fonts and the logo ready. */
export async function brandDocument(title: string, author: string): Promise<{ doc: PDFDocument; f: Fonts; logo: PDFImage }> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle(title);
    doc.setAuthor(author);
    doc.setCreator(BRAND.name);
    const embed = (k: keyof typeof BRAND.fonts) => doc.embedFont(fontBytes(BRAND.fonts[k]), { subset: true });
    const [serif, serifBold, serifItalic, sans, sansMedium, sansSemi, sansBold] = await Promise.all([
        embed('serif'), embed('serifBold'), embed('serifItalic'), embed('sans'), embed('sansMedium'), embed('sansSemi'), embed('sansBold')
    ]);
    const logo = await doc.embedJpg(ownBytes(Buffer.from(LOGO_JPEG_BASE64, 'base64')));
    return { doc, f: { serif, serifBold, serifItalic, sans, sansMedium, sansSemi, sansBold }, logo };
}

/** Characters the fonts can't draw (emoji…) are dropped rather than breaking the PDF. */
export function clean(text: string, font: PDFFont): string {
    const set = new Set(font.getCharacterSet());
    return [...text.normalize('NFC')].map(ch => (set.has(ch.codePointAt(0)!) || ch === ' ' ? ch : '')).join('');
}

export function wrap(text: string, size: number, font: PDFFont, width: number): string[] {
    const out: string[] = [];
    for (const para of clean(text, font).split('\n')) {
        let line = '';
        for (const word of para.split(/ +/)) {
            const t = line ? `${line} ${word}` : word;
            if (font.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = word; } else line = t;
        }
        out.push(line);
    }
    return out;
}

/** A rectangle with round corners; `top` is its top edge (PDF y grows upwards). */
export function roundRect(page: PDFPage, x: number, top: number, w: number, h: number, r: number, opts: { fill?: RGB; border?: RGB; borderWidth?: number } = {}) {
    const rr = Math.min(r, h / 2, w / 2);
    const p = `M ${rr} 0 H ${w - rr} Q ${w} 0 ${w} ${rr} V ${h - rr} Q ${w} ${h} ${w - rr} ${h} H ${rr} Q 0 ${h} 0 ${h - rr} V ${rr} Q 0 0 ${rr} 0 Z`;
    page.drawSvgPath(p, { x, y: top, color: opts.fill, borderColor: opts.border, borderWidth: opts.border ? (opts.borderWidth ?? 0.8) : 0 });
}

/** A small uppercase label with letter spacing (like `t-label` in the admin). */
export function label(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color: RGB, spacing = 1.1): number {
    let cx = x;
    for (const ch of clean(text.toUpperCase(), font)) {
        page.drawText(ch, { x: cx, y, size, font, color });
        cx += font.widthOfTextAtSize(ch, size) + spacing;
    }
    return cx - x;
}
export const labelWidth = (text: string, font: PDFFont, size: number, spacing = 1.1) =>
    [...text.toUpperCase()].reduce((w, ch) => w + font.widthOfTextAtSize(ch, size) + spacing, 0);

/** A rounded pill (badge), like the admin's chips. Returns its width. */
export function pill(page: PDFPage, text: string, x: number, top: number, font: PDFFont, colors: { fill: RGB; text: RGB; border?: RGB }, size = 7.6): number {
    const w = labelWidth(text, font, size, 0.5) + 14;
    const h = size + 8;
    roundRect(page, x, top, w, h, h / 2, { fill: colors.fill, border: colors.border, borderWidth: 0.6 });
    label(page, text, x + 7, top - h + 5.4, font, size, colors.text, 0.5);
    return w;
}

/**
 * The top of every document: the logo and « Elisa Batch Cooking » (as on the site), and on the right
 * what the document is and its date. Returns the y below it.
 */
export function brandHeader(page: PDFPage, f: Fonts, logo: PDFImage, kind: string, detail: string): number {
    const top = A4[1] - M;
    page.drawImage(logo, { x: M, y: top - 34, width: 34, height: 34 });
    const nx = M + 44;
    page.drawText(BRAND.nameParts[0], { x: nx, y: top - 22, size: 13.5, font: f.sansBold, color: C.ink });
    page.drawText(BRAND.nameParts[1], { x: nx + f.sansBold.widthOfTextAtSize(`${BRAND.nameParts[0]} `, 13.5), y: top - 22, size: 13.5, font: f.sansBold, color: C.rose });
    const kw = labelWidth(kind, f.sansSemi, 7.5);
    label(page, kind, M + W - kw, top - 14, f.sansSemi, 7.5, C.rose);
    const dw = f.sans.widthOfTextAtSize(clean(detail, f.sans), 9);
    page.drawText(clean(detail, f.sans), { x: M + W - dw, y: top - 27, size: 9, font: f.sans, color: C.muted });
    page.drawLine({ start: { x: M, y: top - 46 }, end: { x: M + W, y: top - 46 }, thickness: 0.8, color: C.line });
    return top - 46;
}

/** A page title in Playfair, with an optional line under it. Returns the y below. */
export function brandTitle(page: PDFPage, f: Fonts, y: number, title: string, subtitle?: string, size = 24): number {
    let cy = y - 18;
    for (const l of wrap(title, size, f.serif, W)) { cy -= size; page.drawText(l, { x: M, y: cy, size, font: f.serif, color: C.ink }); cy -= 4; }
    if (subtitle) { cy -= 12; page.drawText(clean(subtitle, f.sans), { x: M, y: cy, size: 10, font: f.sans, color: C.muted }); }
    return cy - 6;
}

/** The quiet footer on every page: name · website, and page n / total. */
export function brandFooter(doc: PDFDocument, f: Fonts, what: string) {
    const pages = doc.getPages();
    pages.forEach((pg, i) => {
        pg.drawLine({ start: { x: M, y: M - 8 }, end: { x: M + W, y: M - 8 }, thickness: 0.6, color: C.line });
        pg.drawText(clean(`${BRAND.name} · ${what} · ${BRAND.site}`, f.sans), { x: M, y: M - 22, size: 8, font: f.sans, color: C.faint });
        const pn = pages.length > 1 ? `${i + 1} / ${pages.length}` : '';
        if (pn) pg.drawText(pn, { x: M + W - f.sans.widthOfTextAtSize(pn, 8), y: M - 22, size: 8, font: f.sans, color: C.faint });
    });
}
