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
import { JsonLd } from "@/components/seo/JsonLd";
import { siteGraph } from "@/lib/seo";
import { SITE_URL, BUSINESS_DESCRIPTION } from "@/lib/site";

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

// Defaults only: each public page sets its own title, description, canonical and share preview
// (lib/seo pageMetadata). No canonical here, or every page would inherit the home page's.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Elisa Batch Cooking | Cheffe à domicile & batch cooking à Annecy",
    template: "%s | Elisa Batch Cooking"
  },
  description: BUSINESS_DESCRIPTION,
  applicationName: "Elisa Batch Cooking",
  authors: [{ name: "Elisa Curtelin", url: `${SITE_URL}/a-propos` }],
  creator: "Elisa Batch Cooking",
  icons: {
    icon: "/icon.png",
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Elisa Batch Cooking",
    images: [{ url: "/images/og-image.png", width: 1200, height: 630, alt: "Elisa Batch Cooking, cheffe à domicile à Annecy" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/og-image.png"] },
  robots: { index: true, follow: true },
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
        <JsonLd data={siteGraph()} />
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
      </body>
    </html>
  );
}
export const revalidate = 60;

