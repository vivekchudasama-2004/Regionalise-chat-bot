'use client';

/** Explicit-size skeleton placeholder — prevents CLS when lazy charts load. */
export default function ChartSkeleton({ height, label }: { height: string; label: string }) {
    return (
        <div
            className={`${height} flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/5`}
            role="status"
            aria-live="polite"
            style={{ minHeight: 160 }}
        >
            <span className="text-sm text-slate-500 dark:text-neutral-500 animate-pulse">{label}</span>
        </div>
    );
}
