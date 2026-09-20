/**
 * Unified 8-language (+ English) catalogue for the chat trio
 * (chat, regional-chat, data-chat).
 *
 * Fixes:
 * - regional-chat used lowercase codes ('en-in') while chat used 'en-IN',
 *   so `split('-')[0]` / lookups silently mismatched.
 * - regional-chat's getAppwriteLanguage only mapped en/es/fr/de/zh and
 *   fell back to English for every Indian language.
 * - native-label strings were mojibake (file saved in the wrong encoding).
 */

export interface IndianLanguage {
    /** BCP-47-ish code, always `<lang>-IN` with uppercase region. */
    code: string;
    name: string;
    native: string;
}

export const INDIAN_LANGUAGES: IndianLanguage[] = [
    { code: 'en-IN', name: 'English', native: 'English' },
    { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी' },
    { code: 'mr-IN', name: 'Marathi', native: 'मराठी' },
    { code: 'gu-IN', name: 'Gujarati', native: 'ગુજરાતી' },
    { code: 'ta-IN', name: 'Tamil', native: 'தமிழ்' },
    { code: 'te-IN', name: 'Telugu', native: 'తెలుగు' },
    { code: 'bn-IN', name: 'Bengali', native: 'বাংলা' },
    { code: 'kn-IN', name: 'Kannada', native: 'ಕನ್ನಡ' },
    { code: 'ml-IN', name: 'Malayalam', native: 'മലയാളം' },
];

export const DEFAULT_CHAT_LANGUAGE = 'en-IN';

/** Normalize `en-in` / `en_IN` / `en` -> `en-IN`. Unknown -> default. */
export function normalizeLanguageCode(code: string | null | undefined): string {
    if (!code) return DEFAULT_CHAT_LANGUAGE;
    const base = code.split(/[-_]/)[0].toLowerCase();
    const found = INDIAN_LANGUAGES.find(
        (l) => l.code.split('-')[0].toLowerCase() === base
    );
    return found ? found.code : DEFAULT_CHAT_LANGUAGE;
}

/** `en-IN` -> `en` for the /translate `target_lang` param. */
export function toTranslateLang(code: string): string {
    return normalizeLanguageCode(code).split('-')[0].toLowerCase();
}

/**
 * Appwrite `regional_chats_` collection expects a language label.
 * Every supported language maps to its own label now (previously only
 * en/es/fr/de/zh mapped and all Indian languages collapsed to English).
 * Callers should still fall back to 'English' on an enum-violation (400).
 */
const APPWRITE_LABELS: Record<string, string> = {
    en: 'English',
    hi: 'Hindi',
    mr: 'Marathi',
    gu: 'Gujarati',
    ta: 'Tamil',
    te: 'Telugu',
    bn: 'Bengali',
    kn: 'Kannada',
    ml: 'Malayalam',
};

export function getAppwriteLanguage(code: string | null | undefined): string {
    const base = normalizeLanguageCode(code).split('-')[0].toLowerCase();
    return APPWRITE_LABELS[base] ?? 'English';
}

export function getLanguageName(code: string | null | undefined): string {
    const normalized = normalizeLanguageCode(code);
    return (
        INDIAN_LANGUAGES.find((l) => l.code === normalized)?.name ?? 'English'
    );
}
