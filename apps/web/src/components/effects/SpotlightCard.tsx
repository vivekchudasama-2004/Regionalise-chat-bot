'use client';

import { useCallback, useRef, type CSSProperties, type ReactNode } from 'react';

interface SpotlightCardProps {
    children: ReactNode;
    className?: string;
    style?: CSSProperties;
}

/**
 * SpotlightCard (ReactBits-style) — radial highlight that follows the cursor.
 * Pure CSS + two passive listeners writing CSS vars; no animation loop.
 */
export default function SpotlightCard({ children, className = '', style }: SpotlightCardProps) {
    const ref = useRef<HTMLDivElement>(null);

    const handleMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--fx-mx', `${e.clientX - rect.left}px`);
        el.style.setProperty('--fx-my', `${e.clientY - rect.top}px`);
    }, []);

    return (
        <div
            ref={ref}
            onMouseMove={handleMove}
            className={`fx-spotlight ${className}`}
            style={style}
        >
            {children}
        </div>
    );
}
