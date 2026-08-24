// Translation index — one file per locale, loaded on demand.
// Only en-US ships in the initial bundle; other languages are dynamic imports.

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

/** Dynamically load a locale's messages (code-split per language). */
export async function loadLocale(lang: Language): Promise<Messages> {
    const mod = await LOADERS[lang]();
    return mod.messages;
}
