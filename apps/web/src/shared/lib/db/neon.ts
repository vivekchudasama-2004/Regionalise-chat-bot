import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not defined');
}

export const sql = neon(process.env.DATABASE_URL);

// ---------------------------------------------------------------------------
// Process-local LRU for hot Neon reads.
// Neon HTTP connections are cheap to open, but every query is still a network
// round-trip. Short-TTL caching of hot, low-cardinality reads (reference
// lists, per-user subscription rows) cuts p95 on dashboard routes without
// any extra infrastructure. Writes must invalidate via
// `invalidateQueryCache` (see alerts route).
// ---------------------------------------------------------------------------

type CacheEntry = { expires: number; value: unknown };

const MAX_ENTRIES = 200;
const store = new Map<string, CacheEntry>();

function evictIfFull(): void {
  if (store.size < MAX_ENTRIES) return;
  const oldest = store.keys().next();
  if (!oldest.done) store.delete(oldest.value);
}

/** Run `run()`, caching the resolved value for `ttlMs` (failures never cache). */
export async function cachedQuery<T>(
  key: string,
  ttlMs: number,
  run: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) {
    // Refresh recency for LRU ordering.
    store.delete(key);
    store.set(key, hit);
    return hit.value as T;
  }
  const value = await run();
  evictIfFull();
  store.set(key, { expires: now + ttlMs, value });
  return value;
}

/** Invalidate cached entries whose key starts with `prefix` (call after writes). */
export function invalidateQueryCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Idempotent DDL: CREATE TABLE IF NOT EXISTS runs once per server instance.
// Concurrent requests share one in-flight promise; failures are never cached
// so a transient DB error doesn't poison boot.
// ---------------------------------------------------------------------------

const ddlPromises = new Map<string, Promise<unknown>>();

export function ensureTableOnce(
  key: string,
  ddl: () => Promise<unknown>
): Promise<unknown> {
  let pending = ddlPromises.get(key);
  if (!pending) {
    pending = ddl().catch((err) => {
      if (ddlPromises.get(key) === pending) ddlPromises.delete(key);
      throw err;
    });
    ddlPromises.set(key, pending);
  }
  return pending;
}
