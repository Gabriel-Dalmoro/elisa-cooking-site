'use client';

/**
 * Reading a receipt photo, free and on the phone itself (Tesseract, no server, nothing sent anywhere).
 * The reader is the « artist »: it guesses. The checks below are the « inspector »: a guess that
 * doesn't look like a receipt total is not offered, and Elisa always confirms the amount.
 */

/** The photo, made small (max 1600 px, JPEG): light to send, sharp enough to read. */
export async function shrinkPhoto(file: File): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const i = new Image();
            i.onload = () => resolve(i);
            i.onerror = () => reject(new Error('Photo illisible. Essayez en JPEG ou reprenez la photo.'));
            i.src = url;
        });
        const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Photo illisible');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.8);
    } finally {
        URL.revokeObjectURL(url);
    }
}

export interface ReceiptGuess { total: number | null; shop: string; sure: boolean }

const SHOPS = ['Grand Frais', 'Carrefour', 'E.Leclerc', 'Leclerc', 'Intermarché', 'Auchan', 'Lidl', 'Aldi', 'Biocoop', 'Super U', 'Hyper U', 'Monoprix', 'Casino', 'Picard', 'Netto', 'Naturalia', 'Franprix', 'Spar', 'Métro', 'La Vie Claire'];
const AMOUNT = /(\d{1,4})\s?[.,]\s?(\d{2})(?!\d)/g;

/** Pure: from the text read on the receipt, the total and the shop (tested without a browser). */
export function guessFromText(text: string): ReceiptGuess {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const amountsOf = (line: string) => [...line.matchAll(AMOUNT)].map(m => Number(`${m[1]}.${m[2]}`));
    const all = lines.flatMap(amountsOf).filter(n => n > 0 && n < 2000);

    // Lines that say « total / à payer », not the tax or the change
    const totalLines = lines.filter(l => /total|a payer|à payer|net a|montant|carte|cb\b/i.test(l) && !/tva|rendu|economi|économi|fidélit|fidelit|ht\b/i.test(l));
    const candidates = totalLines.flatMap(amountsOf).filter(n => n > 0 && n < 2000);
    let total: number | null = candidates.length ? Math.max(...candidates) : null;
    let sure = total !== null;

    // Inspector: a total is the biggest amount on the receipt (or very close to it)
    const biggest = all.length ? Math.max(...all) : null;
    if (total !== null && biggest !== null && biggest > total * 1.5) sure = false;
    if (total === null && biggest !== null) { total = biggest; sure = false; }
    if (total !== null && (total < 1 || total > 1500)) { total = null; sure = false; }

    const flat = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const shop = SHOPS.find(s => flat.includes(s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace('.', ''))) || '';
    return { total, shop, sure };
}

/** Reads the photo (a few seconds on a phone; the reader is downloaded once, then kept). */
export async function readReceipt(dataUrl: string): Promise<ReceiptGuess> {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('fra');
    try {
        const { data } = await worker.recognize(dataUrl);
        return guessFromText(data.text || '');
    } finally {
        await worker.terminate();
    }
}
