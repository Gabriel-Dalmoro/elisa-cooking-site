import type { Metadata } from "next";
import { Geist, Geist_Mono, Dancing_Script, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SiteFrame } from "@/components/layout/SiteFrame";
import { PromoBanner } from "@/components/layout/PromoBanner";
import { Suspense } from "react";
import { getSiteConfig } from "@/lib/googleSheets";
import { Analytics } from "@vercel/analytics/react";
import { MicrosoftClarity } from "@/components/analytics/MicrosoftClarity";
import { CookieBanner } from "@/components/analytics/CookieBanner";
import { OG_IMAGE, SITE_URL } from "@/lib/seo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fontHandwriting = Dancing_Script({
  variable: "--font-handwriting",
  subsets: ["latin"],
});

const fontSerif = Playfair_Display({
  variable: "--font-serif",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Elisa Batch Cooking | Cheffe à Domicile & Batch Cooking à Annecy",
    template: "%s | Elisa Batch Cooking"
  },
  description: "Simplifiez votre quotidien avec Elisa, votre cheffe à domicile à Annecy. Batch Cooking : des plats sains, frais et faits maison pour toute la semaine. Avance immédiate active : vous ne payez que 50 %.",
  keywords: ["batch cooking annecy", "chef à domicile annecy", "repas préparés", "cuisine saine", "service à la personne annecy", "elisa batch cooking"],
  authors: [{ name: "Elisa Batch Cooking" }],
  creator: "Elisa Batch Cooking",
  // favicon.ico holds 16, 32 and 48 px; apple-icon.png (180 px) is the iPhone home-screen icon
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    title: "Elisa Batch Cooking | Cheffe à Domicile à Annecy - Repas Sains",
    description: "Gagnez du temps : une semaine de repas sains et faits maison, cuisinés directement chez vous à Annecy. Service déclaré SAP : avance immédiate, vous ne payez que 50 %.",
    siteName: "Elisa Batch Cooking",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Elisa Batch Cooking | Votre Cheffe à Domicile à Annecy",
    description: "Des repas sains et faits maison pour toute la semaine, préparés chez vous par Elisa.",
    images: [OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const config = await getSiteConfig();
  const hasPromo = config?.promoActive;

  return (
    <html lang="fr" className="scroll-smooth">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Service",
              "name": "Elisa Batch Cooking",
              "image": [
                `${SITE_URL}/images/hero-food.png`,
                `${SITE_URL}${OG_IMAGE.url}`
              ],
              "serviceType": "Batch Cooking & Chef à domicile",
              "provider": {
                "@type": "LocalBusiness",
                "name": "Elisa Batch Cooking",
                "image": `${SITE_URL}/images/logo.jpg`,
                "telephone": "+33769420075",
                "priceRange": "€€",
                "address": {
                  "@type": "PostalAddress",
                  "addressLocality": "Annecy",
                  "addressRegion": "Haute-Savoie",
                  "postalCode": "74000",
                  "addressCountry": "FR"
                },
                "geo": {
                  "@type": "GeoCoordinates",
                  "latitude": 45.8992,
                  "longitude": 6.1294
                },
                "sameAs": [
                  "https://www.instagram.com/elisabatchcooking/",
                  "https://wa.me/33769420075"
                ]
              },
              "areaServed": {
                "@type": "City",
                "name": "Annecy"
              },
              "description": "Service de Batch Cooking et Chef à domicile à Annecy. Repas sains et faits maison préparés chez vous. Agrément Service à la Personne."
            })
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${fontHandwriting.variable} ${fontSerif.variable} antialiased selection:bg-brand-rose/20 ${hasPromo ? 'has-promo' : ''}`}
      >
        <SiteFrame
          hasPromo={Boolean(hasPromo)}
          promo={hasPromo ? (
            <Suspense fallback={null}>
              <PromoBanner config={config!} />
            </Suspense>
          ) : null}
          navbar={<Navbar />}
          footer={<Footer />}
        >
          {children}
        </SiteFrame>
        <Analytics />
        <MicrosoftClarity />
        <CookieBanner />
      </body>
    </html>
  );
}
// How often public pages are rebuilt (in seconds). The lowest value in a layout or page wins,
// so this sets the pace for every page. 10 minutes is what the pages themselves ask for:
// each rebuild costs server time and a cache write on Vercel, 1 minute was rebuilding the
// whole site up to 1,440 times a day. /menu keeps its own 5 minutes.
export const revalidate = 600;

