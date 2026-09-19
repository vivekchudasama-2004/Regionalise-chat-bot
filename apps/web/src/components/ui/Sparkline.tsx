'use client';

interface SparklineProps {
    data: number[];
    color?: string;
    height?: number;
    strokeWidth?: number;
    width?: number;
}

/**
 * Zero-dependency SVG sparkline (<1KB, no recharts).
 * Recharts (~400KB) must never be pulled into the dashboard shell
 * just for a 40px decorative line — see OutbreakDashboard perf note.
 */
export default function Sparkline({
    data,
    color = 'currentColor',
    height = 40,
    strokeWidth = 2,
    width = 100,
}: SparklineProps) {
    if (!data || data.length < 2) return null;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const pad = 4;
    const points = data
        .map((val, idx) => {
            const x = (idx / (data.length - 1)) * width;
            const y = height - pad - ((val - min) / range) * (height - pad * 2);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full overflow-visible"
            style={{ height }}
            role="img"
            aria-hidden="true"
            preserveAspectRatio="none"
        >
            <polyline
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

// Generate mock weekly data for demo
export function generateWeeklyData(baseValue: number, variance: number = 0.3): number[] {
    return Array.from({ length: 7 }, (_, i) => {
        const randomFactor = 1 + (Math.random() - 0.5) * variance;
        const trendFactor = 1 + (i * 0.05); // Slight upward trend
        return Math.round(baseValue * randomFactor * trendFactor);
    });
}
