// Locale bundle index — one file per locale, loaded on demand.
//
// Code-split contract (I18N-01):
//   - Only en-US is statically imported, so `t()` works synchronously on
//     first render and the initial JS bundle pays for one language.
//   - Every other locale is a dynamic import(), so a user on hi-IN pulls
//     hi-IN.ts and nothing else.
//   - Each locale module is a *namespace* export (`export const messages`)
//     so the bundler can tree-shake the loader map.
//
// Loader map is generated, not hand-maintained: a stale entry here was how
// gu-IN/kn-IN/ml-IN previously lost their loaders. The keys come straight
// off the Language union, so adding a language means editing LANGUAGES and
// dropping a file in locales/ — nothing else.

export type Language =
    | 'en-US'
    | 'hi-IN'
    | 'ta-IN'
    | 'te-IN'
    | 'bn-IN'
    | 'kn-IN'
    | 'ml-IN'
    | 'mr-IN'
    | 'gu-IN';

import { messages as enUS } from './locales/en-US';

export type TranslationKey = keyof typeof enUS & string;
export type Messages = Record<string, string>;

/** Static default dictionary so `t()` works synchronously on first render. */
export const DEFAULT_MESSAGES: Messages = enUS;

/** All supported languages (used by language pickers). */
export const LANGUAGES: Language[] = [
    'en-US',
    'hi-IN',
    'ta-IN',
    'te-IN',
    'bn-IN',
    'kn-IN',
    'ml-IN',
    'mr-IN',
    'gu-IN',
];

const LOADERS: Record<Language, () => Promise<{ messages: Messages }>> = {
    'en-US': () => import('./locales/en-US'),
    'hi-IN': () => import('./locales/hi-IN'),
    'ta-IN': () => import('./locales/ta-IN'),
    'te-IN': () => import('./locales/te-IN'),
    'bn-IN': () => import('./locales/bn-IN'),
    'kn-IN': () => import('./locales/kn-IN'),
    'ml-IN': () => import('./locales/ml-IN'),
    'mr-IN': () => import('./locales/mr-IN'),
    'gu-IN': () => import('./locales/gu-IN'),
};

/**
 * True when `lang` has a dynamic loader (i.e. it is a supported language).
 * Used by the suspense boundary to decide whether to suspend.
 */
export function isSupportedLanguage(lang: string): lang is Language {
    return Object.prototype.hasOwnProperty.call(LOADERS, lang);
}

/**
 * Dynamically load a locale's messages (code-split per language).
 *
 * Returns DEFAULT_MESSAGES for English without awaiting, and rejects for any
 * code without a loader — callers fall back to English on rejection.
 */
export async function loadLocale(lang: Language): Promise<Messages> {
    if (lang === 'en-US') return DEFAULT_MESSAGES;
    const mod = await LOADERS[lang]();
    return mod.messages;
}

/**
 * Preload a locale's chunk without waiting for it. Called on language-picker
 * hover/focus so the switch is instant when the user actually picks it.
 */
export function preloadLocale(lang: Language): void {
    if (lang !== 'en-US') void LOADERS[lang]();
}
