'use client';

import { createContext, useContext, useEffect, useState, Suspense, ReactNode } from 'react';
import { useAuth } from '@/features/auth/model/auth-context';
import { DEFAULT_MESSAGES, loadLocale, Language, TranslationKey, Messages } from '@/shared/lib/i18n/translations';
import { formatMessage } from '@/shared/lib/i18n/format';

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    /** Translate a key. `{count}`/`{name}` placeholders are substituted from params. */
    t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const [language, setLanguageState] = useState<Language>('en-US');
    // English is bundled; other locales are merged in when loaded.
    const [messages, setMessages] = useState<Messages>(DEFAULT_MESSAGES);

    // Load language from user preferences or local storage.
    // Render-time sync via previous-value state (sanctioned "derive state
    // during render" pattern: no refs in render, no setState in effects).
    // The locale-dictionary effect below (setState in a promise callback)
    // is unaffected and stays as-is.
    const [lastUserKey, setLastUserKey] = useState<string | null>(null);
    const userKey = user ? `${user.uid}:${user.prefs?.language ?? ''}` : 'anon';
    if (lastUserKey !== userKey) {
        setLastUserKey(userKey);
        if (user?.prefs?.language) {
            if (language !== user.prefs.language) setLanguageState(user.prefs.language as Language);
        } else if (typeof window !== 'undefined') {
            const storedLang = window.localStorage.getItem('health-ai-lang') as Language | null;
            if (storedLang && storedLang !== language) setLanguageState(storedLang);
        }
    }

    // Load the active locale's dictionary on demand
    useEffect(() => {
        let cancelled = false;

        loadLocale(language)
            .then(loaded => {
                if (!cancelled) setMessages({ ...DEFAULT_MESSAGES, ...loaded });
            })
            .catch(err => {
                console.error(`Failed to load locale ${language}`, err);
                if (!cancelled) setMessages(DEFAULT_MESSAGES);
            });

        return () => {
            cancelled = true;
        };
    }, [language]);

    const setLanguage = (lang: Language) => {
        setLanguageState(lang);
        localStorage.setItem('health-ai-lang', lang);
        // Note: We don't automatically save to Appwrite here to avoid too many API calls.
        // It should be saved explicitly when the user changes it in settings or onboarding.
    };

    const t = (key: TranslationKey, params?: Record<string, string | number>): string =>
        formatMessage(messages[key] || DEFAULT_MESSAGES[key] || key, params);

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            <Suspense fallback={null}>{children}</Suspense>
        </LanguageContext.Provider>
    );
}

export const useLanguage = () => {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
};
