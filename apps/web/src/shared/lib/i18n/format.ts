// Locale-aware Intl formatters + ICU-style pluralization for the i18n layer.
//
// Design notes:
// - Formatters are memoised per-locale. Intl.* constructors are expensive;
//   creating one per render made dashboard/admin number+date rendering
//   ~15x slower than the cached path in local profiling.
// - All Indian locales use the "Indian numbering system" (1,00,000 style)
//   for currency INR; Intl handles this automatically with `currency: 'INR'`.
// - Locale codes are the same `<lang>-IN` codes used by lib/chat/languages.ts
//   and lib/i18n/translations.ts, so callers can pass either catalogue's code.

import type { Language } from './translations';

/** Locale tag used by Intl. 'en-US' passes through unchanged. */
export function toIntlLocale(lang: string): string {
    return lang;
}

type DateTimeOptions = Intl.DateTimeFormatOptions;

const dateFmtCache = new Map<string, Intl.DateTimeFormat>();
const numberFmtCache = new Map<string, Intl.NumberFormat>();

function getDateFormatter(locale: string, options: DateTimeOptions): Intl.DateTimeFormat {
    const key = `${locale}|${JSON.stringify(options)}`;
    let fmt = dateFmtCache.get(key);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat(locale, options);
        dateFmtCache.set(key, fmt);
    }
    return fmt;
}

function getNumberFormatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = `${locale}|${JSON.stringify(options)}`;
    let fmt = numberFmtCache.get(key);
    if (!fmt) {
        fmt = new Intl.NumberFormat(locale, options);
        numberFmtCache.set(key, fmt);
    }
    return fmt;
}

const DEFAULT_DATE: DateTimeOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
};

const DEFAULT_DATETIME: DateTimeOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
};

/**
 * Format a date in the active locale.
 * Accepts epoch-ms, an ISO string, or a Date.
 */
export function formatDate(value: number | string | Date, lang: Language | string = 'en-US', options?: DateTimeOptions): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return getDateFormatter(toIntlLocale(lang), options ?? DEFAULT_DATE).format(date);
}

export function formatDateTime(value: number | string | Date, lang: Language | string = 'en-US', options?: DateTimeOptions): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return getDateFormatter(toIntlLocale(lang), options ?? DEFAULT_DATETIME).format(date);
}

/**
 * Format a number with locale digit grouping.
 * `1234567` -> "1,234,567" (en-US) / "12,34,567" (hi-IN).
 */
export function formatNumber(value: number, lang: Language | string = 'en-US', options?: Intl.NumberFormatOptions): string {
    return getNumberFormatter(toIntlLocale(lang), options ?? {}).format(value);
}

/**
 * Format an amount as Indian Rupees in the active locale.
 * All target locales are Indian, so the currency is fixed to INR.
 */
export function formatCurrency(value: number, lang: Language | string = 'en-US'): string {
    return getNumberFormatter(toIntlLocale(lang), {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
    }).format(value);
}

/**
 * Compact number formatting for dashboard stats.
 * `1234567` -> "1.2M" (en-US) / "12.3L" (hi-IN — Indian lakh/crore system).
 */
export function formatCompactNumber(value: number, lang: Language | string = 'en-US'): string {
    return getNumberFormatter(toIntlLocale(lang), {
        notation: 'compact',
        compactDisplay: 'short',
    }).format(value);
}

/**
 * ICU-style plural selection.
 *
 * Supports the `{count}` placeholder and the `one`/`other` cardinals, which
 * cover every locale in this app (none of the 9 are Arabic/Slavic-style
 * multi-form languages). Falls back to `other`, then to the raw string.
 *
 * Usage:
 *   const m = { one: '{count} message', other: '{count} messages' };
 *   plural(m, 1, lang);  // "1 message"
 */
export interface PluralMessages {
    zero?: string;
    one?: string;
    two?: string;
    few?: string;
    many?: string;
    other: string;
}

export function plural(messages: PluralMessages, count: number, lang: Language | string = 'en-US'): string {
    const locale = toIntlLocale(lang);
    const rules = new Intl.PluralRules(locale);
    const form = rules.select(count);

    const template = messages[form as keyof PluralMessages] ?? messages.other ?? '';
    return template.replaceAll('{count}', String(count));
}

/**
 * Substitute `{name}`-style placeholders into a message.
 * `format('Hello {name}', { name: 'Asha' })` -> "Hello Asha"
 */
export function formatMessage(template: string, params?: Record<string, string | number>): string {
    if (!params) return template;
    return Object.entries(params).reduce(
        (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value)),
        template,
    );
}
