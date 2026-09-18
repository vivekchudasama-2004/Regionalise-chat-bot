'use client';

interface AuroraBackgroundProps {
    /** Slightly different tints per page */
    variant?: 'teal' | 'blue' | 'violet';
}

const TINTS: Record<NonNullable<AuroraBackgroundProps['variant']>, string[]> = {
    teal: ['rgba(20,184,166,0.22)', 'rgba(59,130,246,0.16)', 'rgba(6,182,212,0.14)'],
    blue: ['rgba(59,130,246,0.20)', 'rgba(20,184,166,0.16)', 'rgba(99,102,241,0.14)'],
    violet: ['rgba(139,92,246,0.18)', 'rgba(59,130,246,0.16)', 'rgba(20,184,166,0.14)'],
};

/**
 * AuroraBackground (ReactBits Aurora/Particles-style, CSS-only).
 * Three blurred gradient blobs drifting on transform animations.
 */
export default function AuroraBackground({ variant = 'teal' }: AuroraBackgroundProps) {
    const [c1, c2, c3] = TINTS[variant];

    return (
        <div className="fx-aurora" aria-hidden="true">
            <div
                className="fx-aurora-blob"
                style={{ background: c1, width: 480, height: 480, top: '-12%', right: '-8%' }}
            />
            <div
                className="fx-aurora-blob"
                style={{ background: c2, width: 420, height: 420, top: '35%', left: '-10%' }}
            />
            <div
                className="fx-aurora-blob"
                style={{ background: c3, width: 460, height: 460, bottom: '-15%', left: '35%' }}
            />
        </div>
    );
}
