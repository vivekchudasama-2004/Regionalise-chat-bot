'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { DEFAULT_MESSAGES, loadLocale, Language, TranslationKey, Messages } from '@/lib/i18n/translations';

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const [language, setLanguageState] = useState<Language>('en-US');
    // English is bundled; other locales are merged in when loaded.
    const [messages, setMessages] = useState<Messages>(DEFAULT_MESSAGES);

    // Load language from user preferences or local storage
    useEffect(() => {
        if (user?.prefs?.language) {
            setLanguageState(user.prefs.language as Language);
        } else {
            const storedLang = localStorage.getItem('health-ai-lang') as Language;
            if (storedLang) {
                setLanguageState(storedLang);
            }
        }
    }, [user]);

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

    const t = (key: TranslationKey): string =>
        messages[key] || DEFAULT_MESSAGES[key] || key;

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            {children}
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
