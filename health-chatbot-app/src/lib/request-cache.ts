/**
 * Lightweight fetch deduplication + TTL cache for GET-style JSON requests.
 *
 * A zero-dependency stand-in for React Query's core win: identical requests
 * fired concurrently share one network call, and results are reused for a
 * short TTL so remounts don't refetch everything.
 *
 * - In-flight requests are deduplicated (N concurrent callers, 1 fetch)
 * - Successful responses are cached for `ttlMs` (failures are never cached)
 */

type CacheEntry = {
    promise: Promise<unknown>;
    expires: number; // epoch ms; Infinity while in-flight
};

const entries = new Map<string, CacheEntry>();

function cacheKey(url: string, init?: RequestInit): string {
    let auth = '';
    const headers = init?.headers;
    if (headers instanceof Headers) {
        auth = headers.get('Authorization') || '';
    } else if (headers && typeof headers === 'object') {
        auth = (headers as Record<string, string>).Authorization || '';
    }
    return `${url}|${auth}`;
}

export function fetchJSONCached<T = unknown>(
    url: string,
    init?: RequestInit,
    ttlMs = 30_000
): Promise<T> {
    const key = cacheKey(url, init);
    const now = Date.now();

    const existing = entries.get(key);
    if (existing && now < existing.expires) {
        return existing.promise as Promise<T>;
    }

    const promise = (async () => {
        const res = await fetch(url, init);
        if (!res.ok) {
            throw new Error(`Request failed (${res.status}): ${url}`);
        }
        return res.json() as Promise<T>;
    })();

    const entry: CacheEntry = { promise, expires: Number.POSITIVE_INFINITY };
    entries.set(key, entry);

    promise.then(
        () => {
            entry.expires = Date.now() + ttlMs;
        },
        () => {
            if (entries.get(key) === entry) entries.delete(key);
        }
    );

    return promise;
}

/** Drop all cached responses (e.g., after a mutation that changes server state). */
export function clearRequestCache(prefix?: string): void {
    if (!prefix) {
        entries.clear();
        return;
    }
    for (const key of Array.from(entries.keys())) {
        if (key.startsWith(prefix)) entries.delete(key);
    }
}
