/**
 * The brand, in one place: the same colours, fonts, corners and logo as the website and the admin,
 * for everything the app generates (PDFs, e-mails). Change it here, everything follows.
 *
 * Website: Playfair Display for titles and names (serif), Geist for everything else (sans),
 * the rose #E1567A, warm greys (Tailwind « stone »), a cream background, white cards with a thin
 * border and round corners (rounded-2xl / 3xl), small uppercase labels.
 */
export const BRAND = {
    name: 'Elisa Batch Cooking',
    nameParts: ['Elisa', 'Batch Cooking'] as const,   // « Elisa » dark, « Batch Cooking » rose (as on the site)
    site: 'elisabatchcooking.com',
    siteUrl: 'https://www.elisabatchcooking.com',
    logoPath: '/icon.png',
    colors: {
        rose: '#E1567A',
        roseDeep: '#C94567',
        roseSoft: '#FFF1F4',
        roseLine: '#FBD0DA',
        ink: '#1C1917',      // stone-900
        body: '#44403C',     // stone-700
        muted: '#78716C',    // stone-500
        faint: '#A8A29E',    // stone-400
        line: '#E7E5E4',     // stone-200
        soft: '#F5F5F4',     // stone-100
        cream: '#FAFAF9',    // the page background
        white: '#FFFFFF',
        green: '#047857', greenSoft: '#ECFDF5', greenLine: '#A7F3D0',     // emerald
        blue: '#0369A1', blueSoft: '#F0F9FF', blueLine: '#BAE6FD',        // sky
        amber: '#B45309', amberSoft: '#FFFBEB', amberLine: '#FDE68A'
    },
    radius: { card: 14, pill: 999, inner: 9 },   // PDF points (≈ rounded-2xl at print size)
    fonts: {
        // Files in /public/fonts (OFL), embedded in the PDFs
        serif: 'PlayfairDisplay_600SemiBold.ttf',
        serifBold: 'PlayfairDisplay_700Bold.ttf',
        serifItalic: 'PlayfairDisplay_400Regular_Italic.ttf',
        sans: 'Geist_400Regular.ttf',
        sansMedium: 'Geist_500Medium.ttf',
        sansSemi: 'Geist_600SemiBold.ttf',
        sansBold: 'Geist_700Bold.ttf'
    },
    // For e-mails (fonts loaded from Google, with fallbacks for mail apps that don't)
    cssSerif: "'Playfair Display', Georgia, 'Times New Roman', serif",
    cssSans: "Geist, 'Helvetica Neue', Helvetica, Arial, sans-serif"
} as const;
