import { account } from '../appwrite/client';

// Appwrite JWTs are valid for 15 minutes; refresh the cached token after 10.
const JWT_TTL_MS = 10 * 60 * 1000;
let cachedJwt: { token: string; expiresAt: number } | null = null;

/**
 * Returns an Authorization header with a fresh Appwrite JWT,
 * or an empty object when the user has no session (call sites decide
 * how to handle the eventual 401/403 from the backend).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    if (!cachedJwt || Date.now() >= cachedJwt.expiresAt) {
      const { jwt } = await account.createJWT();
      cachedJwt = { token: jwt, expiresAt: Date.now() + JWT_TTL_MS };
    }
    return { Authorization: `Bearer ${cachedJwt.token}` };
  } catch {
    return {};
  }
}

/** fetch() wrapper that attaches the Appwrite JWT for protected API routes. */
export async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const authHeaders = await getAuthHeaders();
  Object.entries(authHeaders).forEach(([key, value]) => headers.set(key, value));
  return fetch(url, { ...init, headers });
}
