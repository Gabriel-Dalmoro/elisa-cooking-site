import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import type { Refund, RefundSettings } from '../db/refunds';
import { LOGO_JPEG_BASE64 } from './logo';
import { KIND_LABEL, type GuideDish, type GuideSettings } from './reheat';

/**
 * The « Demande de remboursement de frais avancés – Courses alimentaires », laid out like Elisa's
 * own document (same blocks, same words), with the receipt photo on the next page.
 */

const A4: [number, number] = [595.28, 841.89];
const M = 48; // page margin
const W = A4[0] - 2 * M;
const INK = rgb(0.11, 0.1, 0.09);
const GREY = rgb(0.45, 0.43, 0.41);
const LINE = rgb(0.85, 0.84, 0.83);
const ROSE = rgb(0.882, 0.337, 0.478); // #E1567A, the brand
const ROSE_SOFT = rgb(0.992, 0.949, 0.961);

export const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
export const frDate = (iso: string) => iso.split('-').reverse().join('/');

// The standard PDF fonts only know Western European letters: anything else becomes close enough
const KEEP = new Set(['’', '‘', '“', '”', '–', '—', '€', '…', 'œ', 'Œ', '•']);
function safe(text: string): string {
    return [...text.normalize('NFC')].map(ch => {
        if (ch.charCodeAt(0) < 256 || KEEP.has(ch)) return ch;
        const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
        return base.length === 1 && base.charCodeAt(0) < 256 ? base : '?';
    }).join('');
}

class Writer {
    page: PDFPage;
    y: number;
    constructor(private doc: PDFDocument, private font: PDFFont, private bold: PDFFont, private k = 1) {
        this.page = doc.addPage(A4);
        this.y = A4[1] - M;
    }
    ensure(h: number) {
        if (this.y - h < M) { this.page = this.doc.addPage(A4); this.y = A4[1] - M; }
    }
    lines(text: string, size: number, font: PDFFont, width: number): string[] {
        const out: string[] = [];
        for (const para of safe(text).split('\n')) {
            let line = '';
            for (const word of para.split(/\s+/)) {
                const test = line ? `${line} ${word}` : word;
                if (font.widthOfTextAtSize(test, size) > width && line) { out.push(line); line = word; } else line = test;
            }
            out.push(line);
        }
        return out;
    }
    text(text: string, opts: { size?: number; bold?: boolean; x?: number; width?: number; color?: ReturnType<typeof rgb>; gap?: number; center?: boolean; underline?: boolean } = {}) {
        const size = (opts.size ?? 10.5) * this.k;
        const font = opts.bold ? this.bold : this.font;
        const x = opts.x ?? M;
        const width = opts.width ?? W - (x - M);
        const lh = size * 1.4;
        for (const l of this.lines(text, size, font, width)) {
            this.ensure(lh);
            const w = font.widthOfTextAtSize(l, size);
            const lx = opts.center ? M + (W - w) / 2 : x;
            this.page.drawText(l, { x: lx, y: this.y - size, size, font, color: opts.color ?? INK });
            if (opts.underline) this.page.drawLine({ start: { x: lx, y: this.y - size - 2 }, end: { x: lx + w, y: this.y - size - 2 }, thickness: 0.8, color: INK });
            this.y -= lh;
        }
        this.y -= (opts.gap ?? 0) * this.k;
    }
    /** Vertical space, scaled like the text */
    space(n: number) { this.y -= n * this.k; }
    /** « **Label :** value » on one line: bold label, regular value */
    labelled(label: string, value: string, gap = 6) {
        const size = 10.5 * this.k;
        this.ensure(size * 1.4);
        const l = safe(label);
        this.page.drawText(l, { x: M, y: this.y - size, size, font: this.bold, color: INK });
        const lw = this.bold.widthOfTextAtSize(l, size);
        this.page.drawText(safe(value), { x: M + lw + 3, y: this.y - size, size, font: this.font, color: INK });
        this.y -= size * 1.4 + gap * this.k;
    }
    bullet(text: string, bold = false) {
        const size = 10.5 * this.k;
        this.ensure(size * 1.4);
        this.page.drawText('•', { x: M + 6, y: this.y - size, size, font: this.font, color: INK });
        this.text(text, { x: M + 20, bold, gap: 2 });
    }
    table(rows: [string, string, boolean?][]) {
        const size = 10.5 * this.k, pad = 8 * this.k, col = W / 2;
        for (const [label, value, strong] of rows) {
            const lh = this.lines(label, size, this.bold, col - 2 * pad).length;
            const vh = this.lines(value, size, strong ? this.bold : this.font, col - 2 * pad).length;
            const h = Math.max(lh, vh) * size * 1.4 + 2 * pad;
            this.ensure(h);
            const top = this.y;
            this.page.drawRectangle({ x: M, y: top - h, width: W, height: h, borderColor: LINE, borderWidth: 1, color: strong ? ROSE_SOFT : undefined });
            this.page.drawLine({ start: { x: M + col, y: top }, end: { x: M + col, y: top - h }, thickness: 1, color: LINE });
            this.y = top - pad; this.text(label, { bold: true, x: M + pad, width: col - 2 * pad });
            this.y = top - pad; this.text(value, { bold: Boolean(strong), x: M + col + pad, width: col - 2 * pad });
            this.y = top - h;
        }
    }
}

export interface ReceiptPhoto { shop: string; amount: number; jpeg: Buffer }

/** Who (left), the logo (right), a thin brand line under it: the top of every document. */
async function header(doc: PDFDocument, w: Writer, s: RefundSettings, bold: PDFFont) {
    const top = w.y;
    const logo = await doc.embedJpg(Buffer.from(LOGO_JPEG_BASE64, 'base64'));
    const logoSize = 64;
    w.page.drawImage(logo, { x: A4[0] - M - logoSize, y: top - logoSize + 6, width: logoSize, height: logoSize });
    const [first, ...rest] = safe(s.businessName).split(' ');
    w.page.drawText(first, { x: M, y: top - 14, size: 15, font: bold, color: INK });
    if (rest.length) w.page.drawText(rest.join(' '), { x: M + bold.widthOfTextAtSize(`${first} `, 15), y: top - 14, size: 15, font: bold, color: ROSE });
    w.y = top - 22;
    for (const line of [s.address, s.phone, s.contactEmail].filter(Boolean)) w.text(line, { size: 10, color: GREY, width: W - logoSize - 20 });
    w.y = Math.min(w.y, top - logoSize) - 10;
    w.page.drawLine({ start: { x: M, y: w.y }, end: { x: M + W, y: w.y }, thickness: 1.2, color: ROSE });
    w.space(22);
}

/** Tries a size, then a little smaller, until the content fits on one page. */
async function onOnePage(draw: (k: number) => Promise<PDFDocument>): Promise<PDFDocument> {
    let doc: PDFDocument | null = null;
    for (const k of [1, 0.94, 0.88, 0.82, 0.76, 0.7]) {
        doc = await draw(k);
        if (doc.getPageCount() === 1) return doc;
    }
    return doc!;
}

/** The letter always fits on one page; each receipt follows on its own page. */
export async function buildRefundPdf(refund: Refund, s: RefundSettings, photos: ReceiptPhoto[]): Promise<Uint8Array> {
    const doc = await onOnePage(k => letter(refund, s, k));
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (const [i, p] of photos.entries()) await receiptPage(doc, bold, p, refund, i, photos.length);
    return doc.save();
}

async function letter(refund: Refund, s: RefundSettings, k: number): Promise<PDFDocument> {
    const doc = await PDFDocument.create();
    doc.setTitle(`Remboursement des courses – ${refund.clientName} – ${frDate(refund.sessionDate)}`);
    doc.setAuthor(s.signatureName || s.businessName);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const w = new Writer(doc, font, bold, k);
    await header(doc, w, s, bold);

    const many = refund.receipts.length > 1;
    w.text('Demande de remboursement de frais avancés – Courses alimentaires', { size: 13, bold: true, center: true, underline: true, gap: 12 });
    w.labelled('Client :', refund.clientName);
    w.labelled('Date :', frDate(refund.sessionDate), 14);

    w.text('Madame, Monsieur,', { gap: 8 });
    w.text('Dans le cadre de la prestation de cuisine à domicile que je réalise pour vous, j’ai avancé les frais nécessaires à l’achat des ingrédients et produits indispensables au bon déroulement du service.', { gap: 8 });
    w.text(`Vous trouverez ci-dessous le détail des frais engagés, accompagnés ${many ? 'des tickets de caisse justificatifs que je joins' : 'du ticket de caisse justificatif que je joins'} à ce document :`, { gap: 10 });

    // One receipt: « 64,30 € (Grand Frais) » · several: one line each, then their total
    const groceries = many
        ? [...refund.receipts.map((r, i) => `${r.shop || `Ticket ${i + 1}`} : ${euros(r.amount)}`), `Total des courses : ${euros(refund.groceriesAmount)}`].join('\n')
        : `${euros(refund.groceriesAmount)}${refund.shop ? ` (${refund.shop})` : ''}`;
    w.table([
        ['Désignation des courses', groceries],
        ['Option pâtisserie', refund.pastryAmount ? euros(refund.pastryAmount) : 'Non'],
        ['Frais de déplacement', refund.travelAmount ? euros(refund.travelAmount) : 'Non'],
        ['Total TTC', `= ${refund.total.toFixed(2).replace('.', ',')} euros`, true]
    ]);
    w.space(16);

    w.text('Modalités de remboursement :', { bold: true, gap: 6 });
    w.bullet('Ce montant correspond strictement au remboursement des frais engagés pour les courses et ne constitue pas un revenu ni une prestation taxable.');
    w.bullet('Le remboursement devra être effectué par virement bancaire sur le compte dont les coordonnées sont indiquées ci-dessous :');
    w.space(4);
    if (s.legalName) w.labelled('Nom : ', s.legalName.toUpperCase());
    if (s.iban) w.labelled('IBAN : ', s.iban);
    if (s.bic) w.labelled('BIC : ', s.bic);
    w.space(4);

    // Payment terms: « - » = bullet, **…** = bold line, blank line = space
    for (const raw of s.terms.split('\n')) {
        const line = raw.trim();
        if (!line) { w.space(6); continue; }
        if (line.startsWith('- ')) w.bullet(line.slice(2));
        else if (/^\*\*.*\*\*$/.test(line)) w.text(line.slice(2, -2), { bold: true, gap: 2 });
        else w.text(line, { gap: 4 });
    }
    w.space(6);
    w.text('Je reste à votre disposition pour toute question ou précision.', { gap: 6 });
    w.text('Je vous remercie pour votre confiance et votre compréhension.', { gap: 6 });
    w.text('Bien cordialement,', { gap: 8 });
    if (s.signatureName) w.text(s.signatureName);
    if (s.phone) w.text(s.phone);
    return doc;
}

async function receiptPage(doc: PDFDocument, bold: PDFFont, p: ReceiptPhoto, refund: Refund, i: number, count: number) {
    const img = await doc.embedJpg(p.jpeg);
    const page = doc.addPage(A4);
    const title = safe(`Ticket de caisse${count > 1 ? ` ${i + 1}/${count}` : ''}${p.shop ? ` – ${p.shop}` : ''} – ${euros(p.amount)} – ${frDate(refund.sessionDate)}`);
    page.drawText(title, { x: M, y: A4[1] - M - 12, size: 12, font: bold, color: INK });
    const maxW = W, maxH = A4[1] - 2 * M - 32;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1.5);
    const iw = img.width * scale, ih = img.height * scale;
    page.drawImage(img, { x: M + (maxW - iw) / 2, y: A4[1] - M - 32 - ih, width: iw, height: ih });
}

export function refundFileName(refund: Refund): string {
    const name = refund.clientName.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `Remboursement_courses_${name}_${refund.sessionDate.slice(8, 10)}-${refund.sessionDate.slice(5, 7)}.pdf`;
}

// ---------------------------------------------------------------- the reheating guide

export function guideFileName(clientName: string, dateIso: string): string {
    const name = clientName.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `Guide_rechauffage_${name}_${dateIso.slice(8, 10)}-${dateIso.slice(5, 7)}.pdf`;
}

/** « Guide de conservation et de réchauffage » for one session's dishes, on one page. */
export async function buildGuidePdf(input: {
    clientName: string; sessionDate: string; settings: RefundSettings; guide: GuideSettings; dishes: GuideDish[];
}): Promise<Uint8Array> {
    const doc = await onOnePage(async k => {
        const d = await PDFDocument.create();
        d.setTitle(`Guide de réchauffage – ${input.clientName} – ${frDate(input.sessionDate)}`);
        d.setAuthor(input.settings.signatureName || input.settings.businessName);
        const font = await d.embedFont(StandardFonts.Helvetica);
        const bold = await d.embedFont(StandardFonts.HelveticaBold);
        const w = new Writer(d, font, bold, k);
        await header(d, w, input.settings, bold);

        w.text('Guide de conservation et de réchauffage', { size: 15, bold: true, center: true, gap: 4 });
        w.text(`Pour ${input.clientName} · séance du ${frDate(input.sessionDate)}`, { size: 10.5, color: GREY, center: true, gap: 12 });
        if (input.guide.intro) w.text(input.guide.intro, { gap: 12 });

        for (const dish of input.dishes) {
            w.ensure(60 * k);
            const top = w.y;
            // A rose bar on the left of each dish
            w.text(dish.name, { bold: true, size: 11.5, x: M + 12, gap: 1 });
            const keeps = [
                KIND_LABEL[dish.kind] !== 'Autres plats' ? KIND_LABEL[dish.kind] : '',
                dish.fridgeDays ? `${dish.fridgeDays} jours au réfrigérateur` : '',
                dish.freezable === true ? 'se congèle' : dish.freezable === false ? 'ne se congèle pas' : ''
            ].filter(Boolean).join(' · ');
            if (keeps) w.text(keeps, { size: 9.5, color: ROSE, x: M + 12, gap: 2 });
            w.text(dish.text, { size: 10, x: M + 12, gap: 0 });
            w.page.drawLine({ start: { x: M + 2, y: top - 2 }, end: { x: M + 2, y: w.y + 4 }, thickness: 2.5, color: ROSE });
            w.space(10);
        }
        if (input.guide.outro) { w.space(4); w.text(input.guide.outro, { gap: 8, color: GREY }); }
        w.text('Bon appétit !', { bold: true, size: 11 });
        if (input.settings.signatureName) w.text(input.settings.signatureName, { color: GREY });
        return d;
    });
    return doc.save();
}
