'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

interface AdminPageHeaderProps {
    title: string;
    /** A short fact under the title (a date, a time). Explanations don't go here. */
    meta?: string;
    /** Only for a sub-page (e.g. a dish sheet → « Planning »). The left menu handles everything else. */
    backHref?: string;
    backLabel?: string;
    actionElement?: React.ReactNode;
}

/** Every admin page starts with this: (parent link), title, optional one-line fact, actions. */
export default function AdminPageHeader({ title, meta, backHref, backLabel, actionElement }: AdminPageHeaderProps) {
    const parent = backHref && backHref !== '/admin' ? backHref : null;
    return (
        <div className="pt-6 sm:pt-10 pb-6 max-w-6xl mx-auto px-4 select-none">
            {parent && (
                <Link prefetch={false} href={parent} className="inline-flex items-center gap-1 text-sm font-medium text-stone-500 hover:text-stone-900 mb-2">
                    <ChevronLeft className="w-4 h-4" /> {backLabel?.replace(/^Retour (au |à la |à l’|aux )?/i, '') || 'Retour'}
                </Link>
            )}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1 min-w-0">
                    <h1 className="t-page-title">{title}</h1>
                    {meta && <p className="text-sm text-stone-500">{meta}</p>}
                </div>
                {actionElement && <div className="flex flex-wrap items-center gap-2 shrink-0">{actionElement}</div>}
            </div>
        </div>
    );
}
