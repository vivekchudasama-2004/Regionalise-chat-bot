'use client';

import { type ReactNode } from 'react';

interface MarqueeProps {
    children: ReactNode;
    /** Seconds for one full loop */
    duration?: number;
}

/**
 * Marquee (ReactBits-style infinite scroll strip) — CSS-only, pauses on hover.
 */
export default function Marquee({ children, duration = 28 }: MarqueeProps) {
    return (
        <div className="fx-marquee" aria-hidden="false">
            <div className="fx-marquee-track" style={{ animationDuration: `${duration}s` }}>
                {children}
                {/* duplicated track content for the seamless -50% loop */}
                {children}
            </div>
        </div>
    );
}
