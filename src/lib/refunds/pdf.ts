import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import type { Refund, RefundSettings } from '../db/refunds';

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
    constructor(private doc: PDFDocument, private font: PDFFont, private bold: PDFFont) {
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
        const size = opts.size ?? 10.5;
        const font = opts.bold ? this.bold : this.font;
        const x = opts.x ?? M;
        const width = opts.width ?? W - (x - M);
        const lh = size * 1.45;
        for (const l of this.lines(text, size, font, width)) {
            this.ensure(lh);
            const w = font.widthOfTextAtSize(l, size);
            const lx = opts.center ? M + (W - w) / 2 : x;
            this.page.drawText(l, { x: lx, y: this.y - size, size, font, color: opts.color ?? INK });
            if (opts.underline) this.page.drawLine({ start: { x: lx, y: this.y - size - 2 }, end: { x: lx + w, y: this.y - size - 2 }, thickness: 0.8, color: INK });
            this.y -= lh;
        }
        this.y -= opts.gap ?? 0;
    }
    /** « **Label :** value » on one line: bold label, regular value */
    labelled(label: string, value: string, gap = 6) {
        const size = 10.5;
        this.ensure(size * 1.45);
        const l = safe(label);
        this.page.drawText(l, { x: M, y: this.y - size, size, font: this.bold, color: INK });
        const lw = this.bold.widthOfTextAtSize(l, size);
        this.page.drawText(safe(value), { x: M + lw + 3, y: this.y - size, size, font: this.font, color: INK });
        this.y -= size * 1.45 + gap;
    }
    bullet(text: string, bold = false) {
        const size = 10.5;
        this.ensure(size * 1.45);
        this.page.drawText('•', { x: M + 6, y: this.y - size, size, font: this.font, color: INK });
        this.text(text, { x: M + 20, bold, gap: 2 });
    }
    table(rows: [string, string, boolean?][]) {
        const size = 10.5, pad = 9, col = W / 2;
        for (const [label, value, strong] of rows) {
            const lh = this.lines(label, size, this.bold, col - 2 * pad).length;
            const vh = this.lines(value, size, strong ? this.bold : this.font, col - 2 * pad).length;
            const h = Math.max(lh, vh) * size * 1.45 + 2 * pad;
            this.ensure(h);
            const top = this.y;
            this.page.drawRectangle({ x: M, y: top - h, width: W, height: h, borderColor: LINE, borderWidth: 1 });
            this.page.drawLine({ start: { x: M + col, y: top }, end: { x: M + col, y: top - h }, thickness: 1, color: LINE });
            this.y = top - pad; this.text(label, { bold: true, x: M + pad, width: col - 2 * pad });
            this.y = top - pad; this.text(value, { bold: Boolean(strong), x: M + col + pad, width: col - 2 * pad });
            this.y = top - h;
        }
    }
}

export async function buildRefundPdf(refund: Refund, s: RefundSettings, receipt: Buffer | null): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    doc.setTitle(`Remboursement des courses – ${refund.clientName} – ${frDate(refund.sessionDate)}`);
    doc.setAuthor(s.signatureName || s.businessName);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const w = new Writer(doc, font, bold);

    // Who
    w.text(s.businessName, { size: 11.5 });
    for (const line of [s.address, s.phone, s.contactEmail].filter(Boolean)) w.text(line, { size: 10.5, color: GREY });
    w.y -= 26;

    w.text('Demande de remboursement de frais avancés – Courses alimentaires', { size: 13, bold: true, center: true, underline: true, gap: 14 });
    w.labelled('Client :', refund.clientName);
    w.labelled('Date :', frDate(refund.sessionDate), 18);

    w.text('Madame, Monsieur,', { gap: 8 });
    w.text('Dans le cadre de la prestation de cuisine à domicile que je réalise pour vous, j’ai avancé les frais nécessaires à l’achat des ingrédients et produits indispensables au bon déroulement du service.', { gap: 8 });
    w.text(`Vous trouverez ci-dessous le détail des frais engagés, accompagnés ${receipt ? 'du ticket de caisse justificatif que je joins' : 'des tickets de caisse justificatifs que je joins'} à ce document :`, { gap: 12 });

    w.table([
        ['Désignation des courses', `${euros(refund.groceriesAmount)}${refund.shop ? ` (${refund.shop})` : ''}`],
        ['Option pâtisserie', refund.pastryAmount ? euros(refund.pastryAmount) : 'Non'],
        ['Frais de déplacement', refund.travelAmount ? euros(refund.travelAmount) : 'Non'],
        ['Total TTC', `= ${refund.total.toFixed(2).replace('.', ',')} euros`, true]
    ]);
    w.y -= 22;

    w.text('Modalités de remboursement :', { bold: true, gap: 6 });
    w.bullet('Ce montant correspond strictement au remboursement des frais engagés pour les courses et ne constitue pas un revenu ni une prestation taxable.');
    w.bullet('Le remboursement devra être effectué par virement bancaire sur le compte dont les coordonnées sont indiquées ci-dessous :');
    w.y -= 4;
    if (s.legalName) w.labelled('Nom : ', s.legalName.toUpperCase());
    if (s.iban) w.labelled('IBAN : ', s.iban);
    if (s.bic) w.labelled('BIC : ', s.bic);
    w.labelled('Référence à indiquer : ', refund.reference, 10);

    // Payment terms: « - » = bullet, **…** = bold line, blank line = space
    for (const raw of s.terms.split('\n')) {
        const line = raw.trim();
        if (!line) { w.y -= 6; continue; }
        if (line.startsWith('- ')) w.bullet(line.slice(2));
        else if (/^\*\*.*\*\*$/.test(line)) w.text(line.slice(2, -2), { bold: true, gap: 2 });
        else w.text(line, { gap: 4 });
    }
    w.y -= 8;
    w.text('Je reste à votre disposition pour toute question ou précision.', { gap: 6 });
    w.text('Je vous remercie pour votre confiance et votre compréhension.', { gap: 6 });
    w.text('Bien cordialement,', { gap: 10 });
    if (s.signatureName) w.text(s.signatureName);
    if (s.phone) w.text(s.phone);

    // The receipt, on its own page
    if (receipt) {
        const img = await doc.embedJpg(receipt);
        const page = doc.addPage(A4);
        const title = safe(`Ticket de caisse${refund.shop ? ` – ${refund.shop}` : ''} – ${frDate(refund.sessionDate)}`);
        page.drawText(title, { x: M, y: A4[1] - M - 12, size: 12, font: bold, color: INK });
        const maxW = W, maxH = A4[1] - 2 * M - 32;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1.5);
        const iw = img.width * scale, ih = img.height * scale;
        page.drawImage(img, { x: M + (maxW - iw) / 2, y: A4[1] - M - 32 - ih, width: iw, height: ih });
    }
    return doc.save();
}

export function refundFileName(refund: Refund): string {
    const name = refund.clientName.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return `Remboursement_courses_${name}_${refund.sessionDate.slice(8, 10)}-${refund.sessionDate.slice(5, 7)}.pdf`;
}
