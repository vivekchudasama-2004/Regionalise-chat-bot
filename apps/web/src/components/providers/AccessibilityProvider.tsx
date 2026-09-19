'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface AccessibilityContextType {
    highContrast: boolean;
    toggleHighContrast: () => void;
    reducedMotion: boolean;
    toggleReducedMotion: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | null>(null);

export function useAccessibility() {
    const context = useContext(AccessibilityContext);
    if (!context) {
        throw new Error('useAccessibility must be used within AccessibilityProvider');
    }
    return context;
}

interface AccessibilityProviderProps {
    children: React.ReactNode;
}

export function AccessibilityProvider({ children }: AccessibilityProviderProps) {
    // Lazy initializers read storage once (SSR-safe: window is undefined on
    // the server, so the server snapshot is always `false`, matching SSR).
    const [highContrast, setHighContrast] = useState<boolean>(() =>
        typeof window !== 'undefined' && window.localStorage.getItem('a11y-high-contrast') === 'true',
    );
    const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        if (window.localStorage.getItem('a11y-reduced-motion') === 'true') return true;
        return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    });

    // Syncs DOM classes only — no setState here (react-hooks/set-state-in-effect).
    useEffect(() => {
        document.documentElement.classList.toggle('high-contrast', highContrast);
        document.documentElement.classList.toggle('reduced-motion', reducedMotion);
    }, [highContrast, reducedMotion]);

    const toggleHighContrast = useCallback(() => {
        setHighContrast(prev => {
            const newValue = !prev;
            localStorage.setItem('a11y-high-contrast', String(newValue));
            if (newValue) {
                document.documentElement.classList.add('high-contrast');
            } else {
                document.documentElement.classList.remove('high-contrast');
            }
            return newValue;
        });
    }, []);

    const toggleReducedMotion = useCallback(() => {
        setReducedMotion(prev => {
            const newValue = !prev;
            localStorage.setItem('a11y-reduced-motion', String(newValue));
            if (newValue) {
                document.documentElement.classList.add('reduced-motion');
            } else {
                document.documentElement.classList.remove('reduced-motion');
            }
            return newValue;
        });
    }, []);

    return (
        <AccessibilityContext.Provider value={{
            highContrast,
            toggleHighContrast,
            reducedMotion,
            toggleReducedMotion,
        }}>
            {children}
        </AccessibilityContext.Provider>
    );
}
