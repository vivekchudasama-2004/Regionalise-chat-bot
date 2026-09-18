'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import {
    INDIAN_LANGUAGES,
    getLanguageName,
    normalizeLanguageCode,
} from '@/shared/lib/chat/languages';

interface LanguageSelectorProps {
    value: string;
    onChange: (code: string) => void;
    label?: string;
}

/**
 * Touch-friendly language selector shared by the chat trio.
 * Click/tap to open (the old chat page used hover-only, unreachable on
 * touch), 44px+ targets, Escape/outside to close, arrow-key navigation.
 */
export default function LanguageSelector({
    value,
    onChange,
    label = 'Chat language',
}: LanguageSelectorProps) {
    const normalized = normalizeLanguageCode(value);
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(() =>
        Math.max(
            0,
            INDIAN_LANGUAGES.findIndex((l) => l.code === normalized)
        )
    );
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('keydown', onKey);
        };
    }, [open ]);

    const onListKey = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => {
                const next =
                    e.key === 'ArrowDown'
                        ? (i + 1) % INDIAN_LANGUAGES.length
                        : (i - 1 + INDIAN_LANGUAGES.length) %
                          INDIAN_LANGUAGES.length;
                document.getElementById(`chat-lang-${next}`)?.focus();
                return next;
            });
        }
    };

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={label}
                className="flex items-center gap-2 min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-sm transition-colors border border-slate-200 dark:border-white/10"
            >
                <Globe className="w-3.5 h-3.5" />
                <span>{getLanguageName(normalized)}</span>
                <ChevronDown
                    className={`w-3 h-3 opacity-50 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>

            {open && (
                <div
                    role="listbox"
                    aria-label={label}
                    onKeyDown={onListKey}
                    className="absolute right-0 top-full mt-2 w-52 py-1 rounded-xl bg-white dark:bg-[var(--md-sys-color-night-900)] border border-slate-200 dark:border-white/10 shadow-xl z-50 max-h-[50vh] overflow-y-auto"
                >
                    {INDIAN_LANGUAGES.map((lang, idx) => (
                        <button
                            key={lang.code}
                            id={`chat-lang-${idx}`}
                            role="option"
                            aria-selected={normalized === lang.code}
                            onClick={() => {
                                onChange(lang.code);
                                setOpen(false);
                            }}
                            className={`w-full text-left min-h-[44px] px-4 py-2.5 text-sm flex items-center justify-between hover:bg-slate-50 dark:hover:bg-white/5 transition-colors focus:outline-none focus:bg-slate-50 dark:focus:bg-white/5 ${
                                normalized === lang.code
                                    ? 'text-teal-600 dark:text-teal-400'
                                    : 'text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <span>
                                {lang.name}
                                <span className="ml-2 text-xs opacity-60">
                                    {lang.native}
                                </span>
                            </span>
                            {normalized === lang.code && (
                                <Check className="w-3.5 h-3.5" />
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
