'use client';

/*
 * artifact_id: DS-01-chart-tokens
 * version: 1.0.0
 * created_by: main-session
 * status: final
 * related_requirements: DS-01 (single source of color truth)
 * ---
 * WHY THIS EXISTS
 * Recharts renders <rect>/<path> via SVG presentation attributes (fill=,
 * stroke=). CSS var() references are NOT resolved in SVG attributes, so
 * passing fill="var(--md-sys-chart-1)" silently renders no fill at all.
 * This hook reads the computed token values once from the DOM (the :root
 * where tokens.css lives) and hands recharts real hex strings.
 *
 * WHY A HOOK, NOT A CONSTANT
 * The values flip between light and dark. Reading them at module scope would
 * freeze the light-mode values into the dark-mode bundle. useLayoutEffect +
 * state re-reads after a theme change (the ThemeProvider toggles
 * documentElement.classList, which retriggers the effect via the class
 * dependency).
 *
 * COST
 * One getComputedStyle pass on mount + on theme change. O(1) layout reads;
 * no per-render cost (memoised on the resolved class list).
 */

import { useLayoutEffect, useState } from 'react';

/** Design-token names the charts consume, in ramp order. */
export const CHART_TOKEN_NAMES = [
    '--md-sys-chart-1',
    '--md-sys-chart-2',
    '--md-sys-chart-3',
    '--md-sys-chart-4',
    '--md-sys-chart-5',
    '--md-sys-chart-6',
] as const;

export interface ChartPalette {
    /** The 6-step data-viz ramp, light or dark depending on the active theme. */
    ramp: string[];
    /** Semantic chart surfaces. */
    text: string;
    grid: string;
    axis: string;
    tooltipBg: string;
    tooltipText: string;
    surface: string;
}

const LIGHT_FALLBACK: ChartPalette = {
    ramp: ['#14b8a6', '#3b82f6', '#6366f1', '#92400e', '#b3261e', '#166534'],
    text: '#334155',
    grid: '#e2e8f0',
    axis: '#94a3b8',
    tooltipBg: '#ffffff',
    tooltipText: '#0f172a',
    surface: '#f8fafc',
};

const DARK_FALLBACK: ChartPalette = {
    ramp: ['#2dd4bf', '#60a5fa', '#a5b4fc', '#fbbf24', '#f87171', '#4ade80'],
    text: '#cbd5e1',
    grid: '#1e293b',
    axis: '#475569',
    tooltipBg: '#111a2e',
    tooltipText: '#f1f5f9',
    surface: '#111a2e',
};

function readPalette(isDark: boolean): ChartPalette {
    if (typeof document === 'undefined') return isDark ? DARK_FALLBACK : LIGHT_FALLBACK;

    const root = document.documentElement;
    const style = getComputedStyle(root);

    const pick = (name: string, fallback: string) => {
        const value = style.getPropertyValue(name).trim();
        // Only accept a real hex/rgb from the token; keep the fallback otherwise.
        return /^(?:#[0-9a-fA-F]{3,8}|rgb)/.test(value) ? value : fallback;
    };

    const fallback = isDark ? DARK_FALLBACK : LIGHT_FALLBACK;

    return {
        ramp: CHART_TOKEN_NAMES.map((name, i) => pick(name, fallback.ramp[i])),
        text: pick('--md-sys-color-on-surface-variant', fallback.text),
        grid: pick('--md-sys-color-outline-variant', fallback.grid),
        axis: pick('--md-sys-color-outline', fallback.axis),
        tooltipBg: pick('--md-sys-color-surface-container-low', fallback.tooltipBg),
        tooltipText: pick('--md-sys-color-on-surface', fallback.tooltipText),
        surface: pick('--md-sys-color-surface-container-low', fallback.surface),
    };
}

/**
 * Resolves design tokens into concrete color strings for recharts.
 * Returns the light palette during SSR and the correct one after hydration.
 */
export function useChartPalette(): ChartPalette {
    const [, setIsDark] = useState(false);
    const [palette, setPalette] = useState<ChartPalette>(() => readPalette(false));

    useLayoutEffect(() => {
        const root = document.documentElement;
        const sync = () => {
            const dark = root.classList.contains('dark');
            setIsDark(dark);
            setPalette(readPalette(dark));
        };

        sync();

        // Theme changes flip a class on <html>; observe it so charts re-resolve.
        const observer = new MutationObserver(sync);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });

        return () => observer.disconnect();
    }, []);

    return palette;
}

/**
 * Server-safe / non-React access for cases that cannot use the hook.
 * Reads the CURRENT computed value; only call this in the browser.
 */
export function getChartPaletteNow(): ChartPalette {
    if (typeof document === 'undefined') return LIGHT_FALLBACK;
    return readPalette(document.documentElement.classList.contains('dark'));
}
