'use client';

import React, { useState } from 'react';
import type { FeedbackItem, FeedbackStatus } from '@/lib/db/feedback';

const TABS: { status: FeedbackStatus; label: string }[] = [
    { status: 'new', label: 'Not started' },
    { status: 'seen', label: 'In progress' },
    { status: 'done', label: 'Done' }
];

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/**
 * The team's messages as a to-do list: one tap moves a message to In progress or Done.
 * Done ones leave the main view but stay in their own tab.
 */
export default function FeedbackBoard({ initial, pageLabels }: { initial: FeedbackItem[]; pageLabels: Record<string, string> }) {
    const [items, setItems] = useState(initial);
    const [tab, setTab] = useState<FeedbackStatus>('new');
    const [error, setError] = useState<string | null>(null);

    const move = async (id: string, status: FeedbackStatus) => {
        const before = items;
        setItems(items.map(i => (i.id === id ? { ...i, status } : i)));
        setError(null);
        try {
            const res = await fetch('/api/admin/feedback', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) });
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Not saved');
        } catch (e) {
            setItems(before);
            setError(e instanceof Error ? e.message : 'Not saved');
        }
    };

    const shown = items.filter(i => i.status === tab);
    return (
        <section className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-6">
            <h2 className="t-label mb-3">What they wrote to you</h2>
            <div className="flex flex-wrap gap-2 mb-4" role="tablist">
                {TABS.map(t => {
                    const count = items.filter(i => i.status === t.status).length;
                    const on = tab === t.status;
                    return (
                        <button key={t.status} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.status)}
                            className={`h-9 px-4 rounded-full text-sm font-semibold ${on ? 'bg-stone-900 text-white' : 'bg-white border border-stone-200 text-stone-600 hover:border-stone-300'}`}>
                            {t.label} · {count}
                        </button>
                    );
                })}
            </div>
            {error && <p className="text-sm text-red-700 mb-3">{error}</p>}
            {shown.length === 0 ? (
                <p className="text-sm text-stone-500">{tab === 'new' ? 'Nothing waiting. 🎉' : 'Nothing here.'}</p>
            ) : (
                <ul className="space-y-3">
                    {shown.map(f => (
                        <li key={f.id} className="rounded-2xl bg-stone-50 border border-stone-100 p-3">
                            <p className="text-sm text-stone-900 whitespace-pre-line">« {f.message} »</p>
                            <p className="t-meta mt-1">{f.authorName} · {when(f.createdAt)}{f.page ? ` · ${pageLabels[f.id] || f.page}` : ''}</p>
                            <div className="flex flex-wrap gap-2 mt-2.5">
                                {TABS.filter(t => t.status !== f.status).map(t => (
                                    <button key={t.status} type="button" onClick={() => move(f.id, t.status)}
                                        className={`h-8 px-3 rounded-full text-xs font-semibold border ${t.status === 'done' ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700' : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'}`}>
                                        {t.status === 'done' ? '✓ Done' : t.status === 'seen' ? 'In progress' : 'Not started'}
                                    </button>
                                ))}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
