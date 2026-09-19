'use client';

import { AlertCircle, HeartPulse, X } from 'lucide-react';
import { SkeletonChatMessage } from '@/components/ui/Skeleton';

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
        <div className="convo-empty">
            <span className="convo-empty__orb" aria-hidden="true">
                <HeartPulse className="w-9 h-9" />
            </span>
            <h2 className="convo-empty__title">{title}</h2>
            <p className="convo-empty__sub">{subtitle}</p>
            {suggestions.length > 0 && (
                <div className="convo-empty__grid">
                    {suggestions.map((prompt, idx) => (
                        <button
                            key={idx}
                            onClick={() => onSuggestion?.(prompt)}
                            className="convo-empty__card"
                        >
                            {prompt}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
