'use client';

import { AlertCircle, Sparkles, X } from 'lucide-react';
import { SkeletonChatMessage } from '@/shared/components/Skeleton';

/** Inline, dismissible error banner for chat message areas. */
export function ChatErrorBanner({
    message,
    onDismiss,
}: {
    message: string;
    onDismiss?: () => void;
}) {
    return (
        <div className="flex justify-center">
            <div
                role="alert"
                className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-lg text-sm flex items-center gap-2 backdrop-blur-sm max-w-full"
            >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span className="break-words">{message}</span>
                {onDismiss && (
                    <button
                        onClick={onDismiss}
                        aria-label="Dismiss error"
                        className="ml-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-red-500/10 transition-colors"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                )}
            </div>
        </div>
    );
}

/** Three-bubble loading skeleton for an opening session. */
export function ChatLoadingSkeleton() {
    return (
        <div className="space-y-6" aria-label="Loading messages">
            <SkeletonChatMessage />
            <SkeletonChatMessage isUser />
            <SkeletonChatMessage />
        </div>
    );
}

/** Centered empty state with optional prompt suggestions. */
export function ChatEmptyState({
    title,
    subtitle,
    suggestions = [],
    onSuggestion,
}: {
    title: string;
    subtitle: string;
    suggestions?: string[];
    onSuggestion?: (suggestion: string) => void;
}) {
    return (
        <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-10">
            <div className="fx-orb w-20 h-20 rounded-3xl bg-[var(--lab-accent)] flex items-center justify-center mb-6 shadow-xl">
                <Sparkles className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-2xl font-bold mb-2">
                <span className="fx-gradient-text">{title}</span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mb-8">{subtitle}</p>
            {suggestions.length > 0 && (
                <div className="flex flex-wrap justify-center gap-3">
                    {suggestions.map((prompt, idx) => (
                        <button
                            key={idx}
                            onClick={() => onSuggestion?.(prompt)}
                            className="px-4 py-2.5 min-h-[44px] glass-card text-sm text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 hover:border-teal-500/40 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-teal-500/10 transition-all duration-300"
                        >
                            {prompt}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
