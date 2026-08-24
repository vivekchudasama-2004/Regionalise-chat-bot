'use client';

import { useEffect, useRef, useState } from 'react';

interface RevealProps {
    children: React.ReactNode;
    className?: string;
    /** Stagger delay in ms */
    delay?: number;
    as?: 'div' | 'section';
}

/**
 * Reveal (ReactBits AnimatedContent-style) — fades/slides content in when it
 * enters the viewport. One IntersectionObserver per element, disconnected
 * after first reveal.
 */
export default function Reveal({ children, className = '', delay = 0, as = 'div' }: RevealProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        if (typeof IntersectionObserver === 'undefined') {
            setVisible(true);
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
        );

        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const Tag = as as 'div';

    return (
        <Tag
            ref={ref}
            className={`fx-reveal ${visible ? 'fx-reveal-visible' : ''} ${className}`}
            style={{ ['--fx-delay' as string]: `${delay}ms` }}
        >
            {children}
        </Tag>
    );
}
