'use client';

import React, { useCallback, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

/**
 * In-site replacement for window.confirm / window.alert, styled like the rest of the admin.
 *
 *   const { confirm, alert, confirmDialog } = useConfirm();
 *   if (!(await confirm({ title: '...', tone: 'danger' }))) return;
 *   const answer = await choose({ title: '...', choices: [{ value: 'one', label: '...' }, …] }); // null = cancelled
 *   ... and render {confirmDialog} once in the page.
 */
export interface ConfirmOptions {
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'default' | 'danger';
}

/** A question with several answers (e.g. « only this one » / « this one and the following »). */
export interface ChoiceOptions extends Omit<ConfirmOptions, 'confirmLabel'> {
    choices: { value: string; label: string; hint?: string }[];
}

type PendingState = {
    options: ConfirmOptions;
    isAlert: boolean;
    resolve: (value: boolean) => void;
    choices?: ChoiceOptions['choices'];
    resolveChoice?: (value: string | null) => void;
};

export function useConfirm() {
    const [pending, setPending] = useState<PendingState | null>(null);

    const confirm = useCallback((options: ConfirmOptions) => {
        return new Promise<boolean>(resolve => setPending({ options, isAlert: false, resolve }));
    }, []);

    // Same look, single button — for messages that need acknowledging
    const alert = useCallback((options: ConfirmOptions) => {
        return new Promise<boolean>(resolve => setPending({ options, isAlert: true, resolve }));
    }, []);

    // Several answers: resolves with the chosen value, or null when cancelled
    const choose = useCallback((options: ChoiceOptions) => {
        return new Promise<string | null>(resolve => setPending({
            options, isAlert: false, choices: options.choices, resolve: () => resolve(null), resolveChoice: resolve
        }));
    }, []);

    const close = (value: boolean) => {
        pending?.resolve(value);
        setPending(null);
    };
    const pick = (value: string) => {
        pending?.resolveChoice?.(value);
        setPending(null);
    };

    const isDanger = pending?.options.tone === 'danger';

    const confirmDialog = (
        <Dialog open={!!pending} onOpenChange={open => { if (!open) close(false); }}>
            <DialogContent className="sm:max-w-md bg-white rounded-3xl p-6">
                <DialogHeader>
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-1 ${
                        isDanger ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-rose-50 text-[#E1567A] border border-rose-200'
                    }`}>
                        {isDanger ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
                    </div>
                    <DialogTitle className="font-serif text-lg font-bold text-stone-900 text-left">
                        {pending?.options.title}
                    </DialogTitle>
                </DialogHeader>

                {pending?.options.description && (
                    <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">
                        {pending.options.description}
                    </p>
                )}

                {pending?.choices && (
                    <div className="space-y-2">
                        {pending.choices.map(c => (
                            <button key={c.value} type="button" onClick={() => pick(c.value)}
                                className={`w-full text-left rounded-2xl border px-4 py-3 transition-colors cursor-pointer ${
                                    isDanger ? 'border-stone-200 hover:border-red-300 hover:bg-red-50/60' : 'border-stone-200 hover:border-rose-300 hover:bg-rose-50/60'
                                }`}>
                                <span className="block text-sm font-semibold text-stone-900">{c.label}</span>
                                {c.hint && <span className="block text-xs text-stone-500 mt-0.5">{c.hint}</span>}
                            </button>
                        ))}
                        <button type="button" onClick={() => close(false)} className="w-full h-9 text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer">
                            {pending.options.cancelLabel || 'Annuler'}
                        </button>
                    </div>
                )}

                {!pending?.choices && (
                <DialogFooter className="gap-2 sm:gap-2">
                    {!pending?.isAlert && (
                        <Button
                            variant="outline"
                            onClick={() => close(false)}
                            className="rounded-full text-xs h-9 px-4 border-stone-300 font-semibold cursor-pointer"
                        >
                            {pending?.options.cancelLabel || 'Annuler'}
                        </Button>
                    )}
                    <Button
                        onClick={() => close(true)}
                        className={`rounded-full text-xs h-9 px-5 font-bold cursor-pointer text-white ${
                            isDanger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#E1567A] hover:bg-[#c94567]'
                        }`}
                    >
                        {pending?.options.confirmLabel || (pending?.isAlert ? 'J’ai compris' : 'Confirmer')}
                    </Button>
                </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );

    return { confirm, alert, choose, confirmDialog };
}
