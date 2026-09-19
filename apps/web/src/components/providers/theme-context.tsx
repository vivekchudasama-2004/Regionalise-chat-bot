'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    resolvedTheme: 'light' | 'dark';
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** Client-only stored theme (SSR-safe: server snapshot is always 'light'). */
function readStoredTheme(): Theme {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem('theme') as Theme | null;
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    // Lazy initializer reads storage once (no setState-in-effect round trip).
    const [theme, setTheme] = useState<Theme>(readStoredTheme);
    // Hydration-safe mount gate: server snapshot `false` matches SSR output.
    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );
    // Derived during render — pre-mount always 'light' so SSR output matches.
    const resolvedTheme: Theme = mounted ? theme : 'light';

    useEffect(() => {
        if (!mounted) return;
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(theme);
        window.localStorage.setItem('theme', theme);
    }, [theme, mounted]);

    // Removed the forced dark mode effect to prevent overriding user preference


    return (
        <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        // Return a default value during SSR instead of throwing - defaulting to light
        return {
            theme: 'light' as Theme,
            setTheme: () => { },
            resolvedTheme: 'light' as const
        };
    }
    return context;
}
