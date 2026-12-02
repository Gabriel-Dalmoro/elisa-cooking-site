import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * A page that is built but not switched on yet on the live site: the page itself stays visible
 * behind, greyed and asleep (so you can see what's coming), with a notice in the middle of the
 * screen that follows as you scroll. When `paused` is false, the page as is.
 */
export default function ComingSoon({ paused, title = 'Bientôt disponible', text, children }: {
    paused: boolean;
    title?: string;
    text: string;
    children: React.ReactNode;
}) {
    if (!paused) return <>{children}</>;
    return (
        <div className="relative min-h-[calc(100vh-7.5rem)] lg:min-h-screen overflow-hidden">
            {/* The page, asleep */}
            <div inert aria-hidden className="grayscale opacity-45 blur-[1.5px] select-none pointer-events-none">
                {children}
            </div>
            <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#FAFAF9]/20 via-[#FAFAF9]/50 to-[#FAFAF9]/85" />

            {/* The notice, centred on screen */}
            <div className="absolute inset-0 flex justify-center px-4">
                <div className="sticky top-[22vh] self-start mt-[18vh] w-full max-w-sm">
                    <div className="relative rounded-[28px] bg-white/95 backdrop-blur shadow-[0_24px_60px_-20px_rgba(28,25,23,0.35)] ring-1 ring-stone-200 p-7 text-center space-y-3">
                        <span className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-[#E1567A] to-amber-400 text-white flex items-center justify-center shadow-lg shadow-rose-900/20">
                            <Sparkles className="w-6 h-6" />
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" /> En préparation
                        </span>
                        <p className="font-serif font-semibold text-2xl text-stone-900">{title}</p>
                        <p className="text-sm text-stone-600 leading-relaxed">{text}</p>
                        <p className="t-meta pt-1">Derrière : un aperçu de la page.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
