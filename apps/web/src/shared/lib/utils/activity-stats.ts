/**
 * Pure helpers for dashboard stats + activity lists.
 * Kept DOM-free so they are unit-testable without a runner.
 */

/** Bucket ISO timestamps into per-day counts for the last `days` days (oldest -> newest). */
export function bucketByDay(timestamps: string[], days = 7, now = Date.now()): number[] {
    const buckets = new Array(days).fill(0) as number[];
    const dayMs = 24 * 60 * 60 * 1000;
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startMs = startOfToday.getTime();
    for (const ts of timestamps) {
        const t = new Date(ts).getTime();
        if (Number.isNaN(t)) continue;
        const diffDays = Math.floor((t - startMs) / dayMs);
        // diffDays: 0 = today, -1 = yesterday ... -(days-1) = oldest
        const idx = diffDays + (days - 1);
        if (idx >= 0 && idx < days) buckets[idx] += 1;
    }
    return buckets;
}

/** Weekly delta summary: count in window + share of lifetime total. */
export function weeklyDelta(weekCount: number, total: number): { week: number; pctOfTotal: number } {
    return {
        week: weekCount,
        pctOfTotal: total > 0 ? Math.round((weekCount / total) * 100) : 0,
    };
}

export interface PageSlice<T> {
    items: T[];
    page: number;
    totalPages: number;
    total: number;
}

/** 1-indexed pagination slice. Clamps out-of-range pages. */
export function paginate<T>(all: T[], page: number, pageSize: number): PageSlice<T> {
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
        items: all.slice(start, start + pageSize),
        page: safePage,
        totalPages,
        total,
    };
}

/** Compute the visible window for a fixed-height virtual list. */
export function virtualWindow(
    scrollTop: number,
    viewportHeight: number,
    itemHeight: number,
    totalCount: number,
    overscan = 4
): { start: number; end: number } {
    const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const visible = Math.ceil(viewportHeight / itemHeight) + overscan * 2;
    return { start, end: Math.min(totalCount, start + visible) };
}
