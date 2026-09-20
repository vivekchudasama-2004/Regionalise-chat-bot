/* shared/lib/config/env.ts — single source for environment config.
 * WHY (project-standards §7, e2e Senior-Dev gate): config values were
 * scattered as `process.env.X || '<hardcoded>'` across 8+ call sites, some
 * baking REAL database/project IDs into the bundle. All env access goes
 * through here: IDs are required (fail fast naming the var), the dev API
 * URL has one documented default, optional keys degrade explicitly. */

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === '' ? undefined : value;
}

/**
 * Required config (database IDs, bucket, collections). Throws a clear error
 * naming the missing variable — never silently falls back to a baked-in ID.
 */
export function requiredEnv(name: string): string {
  const value = readEnv(name);
  if (value === undefined) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Copy apps/web/.env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

/** Backend base URL. One documented dev default; prod sets the Render URL. */
export const API_BASE_URL: string =
  readEnv('NEXT_PUBLIC_API_URL') || 'http://127.0.0.1:8001/api';

/** Appwrite database / storage identifiers (required, never defaulted). */
export function appwriteIds(): {
  databaseId: string;
  bucketId: string;
  collectionId: string;
} {
  return {
    databaseId: requiredEnv('NEXT_PUBLIC_APPWRITE_DATABASE_ID'),
    bucketId: requiredEnv('NEXT_PUBLIC_APPWRITE_BUCKET_ID'),
    collectionId: requiredEnv('NEXT_PUBLIC_APPWRITE_COLLECTION_ID'),
  };
}

let mapsWarned = false;

/**
 * Google Maps key (optional feature). Returns null when unset so callers
 * skip the map with an explanation instead of failing opaquely.
 */
export function googleMapsKey(): string | null {
  const key = readEnv('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY');
  if (!key && !mapsWarned) {
    mapsWarned = true;
    console.warn(
      'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not set — the hospital map is disabled. ' +
        'Set it (HTTP-referrer-restricted) to enable maps.',
    );
  }
  return key ?? null;
}
