/**
 * Single source of truth for chat timestamp formatting.
 * Previously duplicated inline in chat/page.tsx, dashboard/page.tsx
 * and activity/page.tsx — import from here instead.
 *
 * All output honours the active locale via Intl (lib/i18n/format).
 * Previously every date fell back to the host default locale, so a
 * hi-IN user saw English month names.
 */

import { formatDate } from '@/shared/lib/i18n/format';

export type LocaleGetter = () => string;
/** "Just now" / "5m ago" / "3h ago" / "2d ago" / locale date. */
export function formatRelativeTime(timestamp: number, getLocale: LocaleGetter = () => 'en-US'): string {
    const diff = Date.now() - timestamp;
    if (diff < 0) return 'Just now';
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(diff / 3600000);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(diff / 86400000);
    if (days < 7) return `${days}d ago`;
    return formatDate(timestamp, getLocale());
}

/** True when two epoch-ms timestamps fall on different calendar days. */
export function isDifferentDay(ts1: number, ts2: number): boolean {
    return new Date(ts1).toDateString() !== new Date(ts2).toDateString();
}

/** "Today" / "Yesterday" / "Monday, Jan 5" separator label. */
export function formatDateSeparator(timestamp: number, getLocale: LocaleGetter = () => 'en-US'): string {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return formatDate(timestamp, getLocale(), {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
    });
}

/** "02:30 PM" style clock label for under-bubble timestamps. */
export function formatClock(timestamp: number, getLocale: LocaleGetter = () => 'en-US'): string {
    return new Date(timestamp).toLocaleTimeString(getLocale(), {
        hour: '2-digit',
        minute: '2-digit',
    });
}
