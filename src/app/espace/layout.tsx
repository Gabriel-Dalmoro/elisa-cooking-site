import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
    title: 'Mon espace',
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, title: 'Mon espace', statusBarStyle: 'default' }
};

export const viewport: Viewport = { themeColor: '#FAFAF9', width: 'device-width', initialScale: 1 };

/** « Mon espace »: the client's app (phone first), without the website's header and footer. */
export default function EspaceLayout({ children }: { children: React.ReactNode }) {
    return <div className="min-h-dvh bg-[#FAFAF9] text-stone-900 font-sans antialiased">{children}</div>;
}
