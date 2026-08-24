'use client';

import { useEffect, useRef, useState } from 'react';

interface CountUpProps {
    end: number;
    duration?: number; // ms
    suffix?: string;
    className?: string;
}

/**
 * CountUp (ReactBits-style) — animates a number when it scrolls into view.
 * Single rAF loop, started once, respects prefers-reduced-motion.
 */
export default function CountUp({ end, duration = 1400, suffix = '', className = '' }: CountUpProps) {
    const ref = useRef<HTMLSpanElement>(null);
    const [value, setValue] = useState(0);
    const started = useRef(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        const reducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (reducedMotion || typeof IntersectionObserver === 'undefined') {
            setValue(end);
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting || started.current) return;
                started.current = true;
                observer.disconnect();

                const t0 = performance.now();
                const tick = (now: number) => {
                    const progress = Math.min((now - t0) / duration, 1);
                    // easeOutCubic
                    const eased = 1 - Math.pow(1 - progress, 3);
                    setValue(Math.round(end * eased));
                    if (progress < 1) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            },
            { threshold: 0.4 }
        );

        observer.observe(el);
        return () => observer.disconnect();
    }, [end, duration]);

    return (
        <span ref={ref} className={`tabular-nums ${className}`}>
            {value}
            {suffix}
        </span>
    );
}
