import React from 'react';
import { Hourglass } from 'lucide-react';

/**
 * A page that is built but not switched on yet on the live site: shown greyed out and not
 * clickable, under a « bientôt disponible » notice. When `paused` is false, the page as is.
 */
export default function ComingSoon({ paused, title, text, children }: {
    paused: boolean;
    title: string;
    text: string;
    children: React.ReactNode;
}) {
    if (!paused) return <>{children}</>;
    return (
        <div className="relative min-h-[70vh]">
            <div className="sticky top-16 lg:top-4 z-20 px-4 pt-4 flex justify-center">
                <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 shadow-lg p-5 flex gap-4">
                    <span className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Hourglass className="w-5 h-5" />
                    </span>
                    <div className="space-y-1">
                        <p className="t-card-title">{title}</p>
                        <p className="text-sm text-stone-600 leading-relaxed">{text}</p>
                    </div>
                </div>
            </div>
            {/* The page itself, visible but asleep */}
            <div inert aria-hidden className="grayscale opacity-40 select-none pointer-events-none">
                {children}
            </div>
        </div>
    );
}
