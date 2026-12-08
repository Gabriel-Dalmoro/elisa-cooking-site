import Link from 'next/link';
import TabBar from './TabBar';

/**
 * The frame of every signed-in screen: the brand at the top, the content, the tab bar at the bottom
 * (on a phone; centred column on a computer). Preview look-alikes get a reminder that nothing is saved.
 */
export const BRAND_ROSE = '#C94567';

export function Brand({ className = '' }: { className?: string }) {
    return <span className={`font-serif font-bold text-[17px] ${className}`}>Elisa <span className="text-[#C94567]">Batch Cooking</span></span>;
}

export default function Frame({ children, initial, preview, tabs = true }: { children: React.ReactNode; initial?: string; preview?: boolean; tabs?: boolean }) {
    return (
        <div className="mx-auto max-w-md min-h-dvh flex flex-col">
            {preview && (
                <p className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs font-semibold text-center px-4 py-2">
                    Aperçu : vous voyez l’espace de ce client. Rien n’est enregistré.
                </p>
            )}
            <header className="px-5 pt-5 pb-2 flex items-center justify-between">
                <Brand />
                {initial && (
                    <Link href="/espace/compte" aria-label="Mon compte" className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center font-bold text-[#C94567]">
                        {initial}
                    </Link>
                )}
            </header>
            <main className={`flex-1 px-4 sm:px-5 pt-2 ${tabs ? 'pb-28' : 'pb-10'} flex flex-col gap-4`}>{children}</main>
            {tabs && <TabBar />}
        </div>
    );
}

/** A white card (the brand's rounded 24 px corners). `tone` rose = the one next step. */
export function Card({ children, tone = 'plain', className = '' }: { children: React.ReactNode; tone?: 'plain' | 'rose' | 'green'; className?: string }) {
    const t = tone === 'rose' ? 'border-rose-200 shadow-[0_8px_24px_-16px_rgba(201,69,103,0.45)]' : tone === 'green' ? 'border-emerald-200' : 'border-stone-200';
    return <section className={`bg-white border rounded-3xl p-5 ${t} ${className}`}>{children}</section>;
}

export function Label({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'rose' | 'green' }) {
    const t = tone === 'rose' ? 'bg-rose-50 text-[#A8385A] px-2.5 py-1 rounded-full' : tone === 'green' ? 'bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full' : 'text-stone-500';
    return <p className={`self-start text-[11px] font-bold uppercase tracking-[0.08em] ${t}`}>{children}</p>;
}

export const buttonClass = 'h-[52px] rounded-full bg-[#C94567] hover:bg-[#B23C5B] text-white text-base font-bold flex items-center justify-center gap-2 px-6 transition-colors disabled:bg-stone-200 disabled:text-stone-500';
export const ghostButtonClass = 'h-12 rounded-full border border-stone-300 bg-white text-stone-900 text-[15px] font-semibold flex items-center justify-center px-5 hover:border-stone-400';
