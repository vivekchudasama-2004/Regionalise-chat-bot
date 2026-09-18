'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

/**
 * Material 3 basic dialog: scrim + centered container, headline,
 * supporting text, and text-button actions. Escape dismisses;
 * initial focus lands on the cancel action.
 */
export default function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Delete',
    cancelLabel = 'Cancel',
    destructive = true,
    busy = false,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const cancelRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        cancelRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onCancel]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={onCancel}
        >
            <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="m3-dialog-title"
                aria-describedby="m3-dialog-message"
                className="w-full max-w-sm rounded-3xl bg-white dark:bg-[var(--md-sys-color-night-900)] border border-slate-200 dark:border-white/10 shadow-2xl p-6 animate-in"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex flex-col items-center text-center">
                    <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${destructive
                            ? 'bg-red-500/10 text-red-500 dark:text-red-400'
                            : 'bg-indigo-500/10 text-indigo-500 dark:text-indigo-400'
                            }`}
                    >
                        <AlertTriangle className="w-6 h-6" />
                    </div>
                    <h2 id="m3-dialog-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                        {title}
                    </h2>
                    <p id="m3-dialog-message" className="mt-2 text-sm text-slate-500 dark:text-neutral-400">
                        {message}
                    </p>
                </div>
                <div className="mt-6 flex justify-end gap-2">
                    <button
                        ref={cancelRef}
                        type="button"
                        onClick={onCancel}
                        disabled={busy}
                        className="px-4 py-2.5 rounded-full text-sm font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 transition-colors disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={busy}
                        className={`px-4 py-2.5 rounded-full text-sm font-semibold transition-colors disabled:opacity-50 ${destructive
                            ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
                            : 'text-teal-700 dark:text-teal-300 hover:bg-teal-500/10'
                            }`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
