'use client';

interface RevealProps {
    children: React.ReactNode;
    className?: string;
    /** Stagger delay in ms */
    delay?: number;
    as?: 'div' | 'section';
}

/**
 * Reveal — retired scroll animation (ui-slop-audit: scroll-reveal HIT).
 * Motion budget is open/confirm/expand only, so this is now a static
 * passthrough that renders children with no observer and no animation.
 * Kept as a component so existing imports keep working; new code must
 * not use it for entrance effects. */
export default function Reveal({ children, className = '', as = 'div' }: RevealProps) {
    const Tag = as as 'div';

    return (
        <Tag className={className}>
            {children}
        </Tag>
    );
}
