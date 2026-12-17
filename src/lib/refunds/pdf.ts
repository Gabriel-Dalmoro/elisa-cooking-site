import { PDFDocument, PDFImage, PDFPage, type RGB } from 'pdf-lib';
import type { Refund, RefundSettings } from '../db/refunds';
import { KIND_LABEL, KIND_ORDER, type GuideDish, type GuideWeek } from './reheat';
import { A4, brandDocument, brandFooter, brandHeader, brandTitle, C, ownBytes, clean, label, M, roundRect, W, wrap, type Fonts } from '../brand/pdf';
import { BRAND } from '../brand/tokens';

/**
 * The documents sent to clients after a session, in the brand (lib/brand): the groceries refund
 * request (Elisa's own wording) with its receipts, and the reheating guide (her own layout).
 */

export const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
export const frDate = (iso: string) => iso.split('-').reverse().join('/');

/** Writes down a page, at a scale (a long text is set a little smaller to stay on one page). */
class Flow {
    y: number;
    constructor(public doc: PDFDocument, public page: PDFPage, public f: Fonts, y: number, public k = 1) { this.y = y; }
    ensure(h: number) {
        if (this.y - h < M + 14) { this.page = this.doc.addPage(A4); this.y = A4[1] - M; }
    }
    space(n: number) { this.y -= n * this.k; }
    text(text: string, o: { font?: keyof Fonts; size?: number; color?: RGB; x?: number; width?: number; gap?: number; lh?: number } = {}) {
        const font = this.f[o.font || 'sans'];
        const size = (o.size ?? 10) * this.k;
        const x = o.x ?? M;
        const lh = size * (o.lh ?? 1.5);
        for (const l of wrap(text, size, font, o.width ?? W - (x - M))) {
            this.ensure(lh);
            this.page.drawText(l, { x, y: this.y - size, size, font, color: o.color ?? C.body });
            this.y -= lh;
        }
        this.y -= (o.gap ?? 0) * this.k;
    }
    /** « Label : » in semibold, then the text */
    rich(lab: string, text: string, o: { size?: number; x?: number; width?: number; gap?: number; color?: RGB } = {}) {
        const size = (o.size ?? 10) * this.k, x = o.x ?? M, width = o.width ?? W - (x - M), lh = size * 1.5;
        const head = lab ? `${clean(lab, this.f.sansSemi)} : ` : '';
        const hw = this.f.sansSemi.widthOfTextAtSize(head, size);
        const words = clean(text, this.f.sans).split(/ +/);
        let line = '', first = true;
        const flush = () => {
            this.ensure(lh);
            if (first && head) this.page.drawText(head, { x, y: this.y - size, size, font: this.f.sansSemi, color: C.ink });
            this.page.drawText(line, { x: x + (first ? hw : 0), y: this.y - size, size, font: this.f.sans, color: o.color ?? C.body });
            this.y -= lh; first = false; line = '';
        };
        for (const word of words) {
            const t = line ? `${line} ${word}` : word;
            if (this.f.sans.widthOfTextAtSize(t, size) > width - (first ? hw : 0) && line) { flush(); line = word; } else line = t;
        }
        flush();
        this.y -= (o.gap ?? 0) * this.k;
    }
    bullet(lab: string, text: string, color: RGB = C.rose) {
        const size = 10 * this.k;
        this.ensure(size * 1.5);
        this.page.drawCircle({ x: M + 4, y: this.y - size * 0.68, size: 1.8 * this.k, color });
        this.rich(lab, text, { x: M + 14, gap: 3 });
    }
}

// ---------------------------------------------------------------- the refund request

export interface ReceiptPhoto { shop: string; amount: number; jpeg: Buffer }

/** Tries a size, then a little smaller, until the content fits on one page. */
async function onOnePage(draw: (k: number) => Promise<{ doc: PDFDocument; f: Fonts; logo: PDFImage }>) {
    let out = null;
    for (const k of [1, 0.95, 0.9, 0.85, 0.8, 0.75]) {
        out = await draw(k);
        if (out.doc.getPageCount() === 1) return out;
    }
    return out!;
}

/** The letter on one page; each receipt follows on its own page. */
export async function buildRefundPdf(refund: Refund, s: RefundSettings, photos: ReceiptPhoto[]): Promise<Uint8Array> {
    const { doc, f, logo } = await onOnePage(k => letter(refund, s, k));
    for (const [i, p] of photos.entries()) await receiptPage(doc, f, logo, p, refund, i, photos.length);
    brandFooter(doc, f, 'Remboursement des courses');
    return doc.save();
}

async function letter(refund: Refund, s: RefundSettings, k: number) {
    const { doc, f, logo } = await brandDocument(`Remboursement des courses – ${refund.clientName} – ${frDate(refund.sessionDate)}`, s.signatureName || s.businessName);
    const page = doc.addPage(A4);
    let y = brandHeader(page, f, logo, 'Remboursement de courses', `Séance du ${frDate(refund.sessionDate)}`);
    y = brandTitle(page, f, y, 'Demande de remboursement', 'Frais avancés · Courses alimentaires', 22 * Math.max(k, 0.9));
    const w = new Flow(doc, page, f, y - 10 * k, k);

    // Who, when, how much — at a glance
    const boxH = 58 * k;
    roundRect(page, M, w.y, W, boxH, 14, { fill: C.cream, border: C.line });
    const col = W / 3;
    const cell = (i: number, lab: string, value: string, big = false) => {
        const x = M + 16 + i * col;
        label(page, lab, x, w.y - 20 * k, f.sansSemi, 7 * k, C.muted, 0.9);
        const size = (big ? 17 : 12.5) * k;
        const v = wrap(value, size, f.serif, col - 24)[0];
        page.drawText(v, { x, y: w.y - 20 * k - 8 - size, size, font: f.serif, color: big ? C.rose : C.ink });
    };
    cell(0, 'Client', refund.clientName);
    cell(1, 'Séance', frDate(refund.sessionDate));
    cell(2, 'À rembourser', euros(refund.total), true);
    w.y -= boxH + 18 * k;

    const many = refund.receipts.length > 1;
    w.text('Madame, Monsieur,', { gap: 6 });
    w.text('Dans le cadre de la prestation de cuisine à domicile que je réalise pour vous, j’ai avancé les frais nécessaires à l’achat des ingrédients et produits indispensables au bon déroulement du service.', { gap: 6 });
    w.text(`Vous trouverez ci-dessous le détail des frais engagés, accompagnés ${many ? 'des tickets de caisse justificatifs que je joins' : 'du ticket de caisse justificatif que je joins'} à ce document :`, { gap: 12 });

    // The details, as a card with rows
    const rows: [string, string][] = [
        ...refund.receipts.map((r, i): [string, string] => [`Courses${r.shop ? ` · ${r.shop}` : many ? ` · ticket ${i + 1}` : ''}`, euros(r.amount)]),
        ['Option pâtisserie', refund.pastryAmount ? euros(refund.pastryAmount) : 'Non'],
        ['Frais de déplacement', refund.travelAmount ? euros(refund.travelAmount) : 'Non']
    ];
    const rh = 24 * k, head = 26 * k, totalH = 34 * k;
    const cardH = head + rows.length * rh + totalH;
    roundRect(page, M, w.y, W, cardH, 14, { fill: C.white, border: C.line });
    label(page, 'Détail des frais', M + 16, w.y - 17 * k, f.sansSemi, 7 * k, C.muted, 0.9);
    let ry = w.y - head;
    for (const [lab, val] of rows) {
        page.drawLine({ start: { x: M + 16, y: ry }, end: { x: M + W - 16, y: ry }, thickness: 0.5, color: C.line });
        const size = 10 * k;
        page.drawText(clean(lab, f.sans), { x: M + 16, y: ry - rh / 2 - size / 3, size, font: f.sans, color: C.body });
        const vw = f.sansMedium.widthOfTextAtSize(val, size);
        page.drawText(val, { x: M + W - 16 - vw, y: ry - rh / 2 - size / 3, size, font: f.sansMedium, color: val === 'Non' ? C.faint : C.ink });
        ry -= rh;
    }
    // Total: a rose band at the bottom of the card
    roundRect(page, M + 6, ry - 2, W - 12, totalH - 8, 10, { fill: C.roseSoft });
    const ts = 11 * k;
    page.drawText('Total TTC', { x: M + 16, y: ry - totalH / 2 - ts / 3 + 1, size: ts, font: f.sansSemi, color: C.ink });
    const tv = euros(refund.total), tvs = 15 * k;
    page.drawText(tv, { x: M + W - 16 - f.serif.widthOfTextAtSize(tv, tvs), y: ry - totalH / 2 - tvs / 3 + 1, size: tvs, font: f.serif, color: C.rose });
    w.y -= cardH + 18 * k;

    // How to pay it back
    label(page, 'Modalités de remboursement', M, w.y - 8 * k, f.sansSemi, 7.5 * k, C.rose, 0.9);
    w.space(16);
    w.bullet('', 'Ce montant correspond strictement au remboursement des frais engagés pour les courses et ne constitue pas un revenu ni une prestation taxable.');
    w.bullet('', 'Le remboursement devra être effectué par virement bancaire sur le compte dont les coordonnées sont indiquées ci-dessous.');
    w.space(6);

    // The bank account, in a soft rose card
    const bank: [string, string][] = [['Titulaire', s.legalName.toUpperCase()], ['IBAN', s.iban], ['BIC', s.bic]].filter(([, v]) => v) as [string, string][];
    const bh = 22 * k + bank.length * 17 * k + 8 * k;
    roundRect(page, M, w.y, W, bh, 14, { fill: C.roseSoft, border: C.roseLine });
    label(page, 'Coordonnées bancaires', M + 16, w.y - 16 * k, f.sansSemi, 7 * k, C.roseDeep, 0.9);
    let by = w.y - 22 * k;
    for (const [lab, val] of bank) {
        const size = 10 * k;
        page.drawText(lab, { x: M + 16, y: by - 12 * k, size, font: f.sans, color: C.muted });
        page.drawText(clean(val, f.sansSemi), { x: M + 90, y: by - 12 * k, size, font: f.sansSemi, color: C.ink });
        by -= 17 * k;
    }
    w.y -= bh + 14 * k;

    // Payment terms: « - » = bullet, **…** = bold line, blank line = space
    for (const raw of s.terms.split('\n')) {
        const line = raw.trim();
        if (!line) { w.space(5); continue; }
        if (line.startsWith('- ')) w.bullet('', line.slice(2));
        else if (/^\*\*.*\*\*$/.test(line)) w.text(line.slice(2, -2), { font: 'sansSemi', color: C.ink, gap: 1 });
        else w.text(line, { gap: 3 });
    }
    w.space(8);
    w.text('Je reste à votre disposition pour toute question ou précision. Je vous remercie pour votre confiance et votre compréhension.', { gap: 6 });
    w.text('Bien cordialement,', { gap: 4 });
    if (s.signatureName) w.text(s.signatureName, { font: 'serif', size: 13, color: C.ink, gap: 0 });
    if (s.phone || s.contactEmail) w.text([s.phone, s.contactEmail].filter(Boolean).join(' · '), { size: 9, color: C.muted });
    return { doc, f, logo };
}

async function receiptPage(doc: PDFDocument, f: Fonts, logo: PDFImage, p: ReceiptPhoto, refund: Refund, i: number, count: number) {
    const img = await doc.embedJpg(ownBytes(p.jpeg));
    const page = doc.addPage(A4);
    const y = brandHeader(page, f, logo, `Ticket de caisse${count > 1 ? ` ${i + 1} / ${count}` : ''}`, `Séance du ${frDate(refund.sessionDate)}`);
    const t = brandTitle(page, f, y, p.shop || `Ticket ${i + 1}`, `${euros(p.amount)} · ${refund.clientName}`, 18);
    const top = t - 10, maxW = W - 24, maxH = top - M - 36;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1.6);
    const iw = img.width * scale, ih = img.height * scale;
    roundRect(page, M + (W - iw) / 2 - 10, top, iw + 20, ih + 20, 14, { fill: C.cream, border: C.line });
    page.drawImage(img, { x: M + (W - iw) / 2, y: top - 10 - ih, width: iw, height: ih });
}

export function refundFileName(refund: Refund): string {
    const name = refund.clientName.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `Remboursement_courses_${name}_${refund.sessionDate.slice(8, 10)}-${refund.sessionDate.slice(5, 7)}.pdf`;
}

// ---------------------------------------------------------------- the reheating guide

export function guideFileName(who: string, dateIso: string): string {
    const name = who.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `Guide_rechauffage_${name}_${dateIso.slice(8, 10)}-${dateIso.slice(5, 7)}.pdf`;
}

export interface GuideInput {
    settings: RefundSettings;
    subtitle: string;            // « Pour Pauline Chevrin · séance du 02/12/2026 » or « Semaine du 30 novembre »
    detail: string;              // top right: « Séance du 02/12/2026 » / « Semaine du 30 novembre »
    week: GuideWeek;
    closing: string;
    dishes: GuideDish[];
}

/** « (Recommandé) » is stored in the first method's name; the guide shows it as a small « conseillé ». */
export const methodName = (label: string) => label.replace(/\s*\((recommandé|conseillé)\)\s*$/i, '').trim();
export const isRecommended = (label: string) => /\((recommandé|conseillé)\)\s*$/i.test(label);

/** One line of facts under a dish: how long it keeps, freezing, « eat it first ». */
export function dishFacts(d: Pick<GuideDish, 'fridgeText' | 'freezable' | 'freezeText'>): string[] {
    const facts: string[] = [];
    if (d.fridgeText) facts.push(`${d.fridgeText} au frigo`);
    if (d.freezable === true) facts.push(`Se congèle${d.freezeText ? ` (${d.freezeText})` : ''}`);
    if (d.freezable === false) facts.push(`Ne se congèle pas${d.freezeText ? ` (${d.freezeText})` : ''}`);
    return facts;
}

/**
 * « Guide de réchauffage & dégustation », in the brand: easy to read, like a page of a cookbook.
 * No boxes: the chef's tip, then each dish with one line of facts and its ways to reheat, all
 * written the same way (the recommended one simply says « conseillé »), separated by fine lines.
 */
export async function buildGuidePdf(input: GuideInput): Promise<Uint8Array> {
    const { doc, f, logo } = await brandDocument(`Guide de réchauffage & dégustation – ${input.subtitle}`, input.settings.signatureName || BRAND.name);
    let page = doc.addPage(A4);
    let y = brandHeader(page, f, logo, 'Guide de réchauffage', input.detail);
    y = brandTitle(page, f, y, 'Réchauffage & dégustation', input.subtitle, 24);
    y -= 14;
    const room = (h: number) => { if (y - h < M + 20) { page = doc.addPage(A4); y = A4[1] - M; } };
    const hairline = (at: number) => page.drawLine({ start: { x: M, y: at }, end: { x: M + W, y: at }, thickness: 0.5, color: C.line });

    /** Words wrapped to a width, the first line leaving room for a bold « Title : ». */
    const lines = (text: string, size: number, width: number, firstIndent = 0) => {
        const out: string[] = [];
        let line = '';
        for (const word of clean(text, f.sans).split(/ +/)) {
            const t = line ? `${line} ${word}` : word;
            if (f.sans.widthOfTextAtSize(t, size) > width - (out.length ? 0 : firstIndent) && line) { out.push(line); line = word; } else line = t;
        }
        out.push(line);
        return out;
    };

    // « Le Conseil de la Cheffe »: the week's few words, set like an introduction
    const tips = input.week.tips.filter(t => t.title || t.text);
    if (tips.length) {
        const size = 10, lh = 15;
        const greet = input.week.greeting ? wrap(input.week.greeting, 11, f.serifItalic, W) : [];
        const items = tips.map(t => {
            const head = t.title ? `${clean(t.title, f.sansSemi)} : ` : '';
            const hw = f.sansSemi.widthOfTextAtSize(head, size);
            return { head, hw, lines: lines(t.text, size, W - 14, hw) };
        });
        room(30 + greet.length * 16 + items.reduce((h, it) => h + it.lines.length * lh + 4, 0));
        label(page, 'Le conseil de la cheffe', M, y - 8, f.sansBold, 8, C.rose, 1.4);
        y -= 26;
        for (const l of greet) { page.drawText(l, { x: M, y, size: 11, font: f.serifItalic, color: C.ink }); y -= 16; }
        y -= 4;
        for (const it of items) {
            page.drawCircle({ x: M + 3, y: y + 3.3, size: 1.7, color: C.rose });
            it.lines.forEach((l, i) => {
                if (i === 0 && it.head) page.drawText(it.head, { x: M + 14, y, size, font: f.sansSemi, color: C.ink });
                page.drawText(l, { x: M + 14 + (i === 0 ? it.hw : 0), y, size, font: f.sans, color: C.body });
                y -= lh;
            });
            y -= 4;
        }
        y -= 12;
    }

    // The dishes, by kind. Each is measured first, so a dish never breaks across two pages.
    const nameW = 118, textX = M + nameW + 14, textW = W - nameW - 14, size = 9.8, lh = 14.5;
    const measure = (d: GuideDish) => {
        const title = wrap(d.name, 13.5, f.serif, W);
        const facts = dishFacts(d).join('   ·   ');
        const methods = d.methods.map(m => {
            const name = wrap(methodName(m.label) || 'Réchauffage', size, f.sansSemi, nameW);
            const text = lines(m.text, size, textW);
            const tag = isRecommended(m.label);
            return { name, text, tag, h: Math.max(text.length, name.length + (tag ? 1 : 0)) * lh + 6 };
        });
        const h = title.length * 18 + (facts || d.warning ? 18 : 2) + 8 + methods.reduce((t, m) => t + m.h, 0) + 18;
        return { d, title, facts, methods, h };
    };
    const draw = (c: ReturnType<typeof measure>) => {
        for (const l of c.title) { page.drawText(l, { x: M, y: y - 13, size: 13.5, font: f.serif, color: C.ink }); y -= 18; }
        if (c.facts || c.d.warning) {
            let x = M;
            const fs = 8.8, fy = y - 11;
            if (c.facts) { const t = clean(c.facts, f.sans); page.drawText(t, { x, y: fy, size: fs, font: f.sans, color: C.muted }); x += f.sans.widthOfTextAtSize(t, fs); }
            if (c.d.warning) {
                const t = clean(`${c.facts ? '   ·   ' : ''}${c.d.warning}`, f.sansSemi);
                page.drawText(t, { x, y: fy, size: fs, font: f.sansSemi, color: C.roseDeep });
            }
            y -= 18;
        } else y -= 2;
        y -= 8;
        for (const m of c.methods) {
            let ny = y - size;
            for (const l of m.name) { page.drawText(l, { x: M, y: ny, size, font: f.sansSemi, color: C.ink }); ny -= lh; }
            if (m.tag) page.drawText('conseillé', { x: M, y: ny, size: 8, font: f.sansMedium, color: C.rose });
            let ty = y - size;
            for (const l of m.text) { page.drawText(l, { x: textX, y: ty, size, font: f.sans, color: C.body }); ty -= lh; }
            y -= m.h;
        }
        y -= 4;
        hairline(y);
        y -= 14;
    };
    for (const kind of KIND_ORDER) {
        const list = input.dishes.filter(d => d.kind === kind);
        if (!list.length) continue;
        const cards = list.map(measure);
        room(30 + cards[0].h);
        const lw = label(page, KIND_LABEL[kind], M, y - 10, f.sansBold, 8, C.rose, 1.4);
        page.drawLine({ start: { x: M + lw + 10, y: y - 7 }, end: { x: M + W, y: y - 7 }, thickness: 0.6, color: C.roseLine });
        y -= 30;
        for (const c of cards) { room(c.h); draw(c); }
        y -= 6;
    }

    // « Toute l'équipe … vous souhaite … »: a few words to close, no frame
    if (input.closing) {
        const cl = wrap(input.closing, 11.5, f.serifItalic, W - 60);
        room(20 + cl.length * 17);
        y -= 6;
        for (const l of cl) {
            page.drawText(l, { x: M + (W - f.serifItalic.widthOfTextAtSize(l, 11.5)) / 2, y: y - 11.5, size: 11.5, font: f.serifItalic, color: C.roseDeep });
            y -= 17;
        }
    }
    brandFooter(doc, f, 'Guide de réchauffage & dégustation');
    return doc.save();
}
