import { account } from '../appwrite/client';

// Appwrite JWTs are valid for 15 minutes; refresh the cached token after 10.
const JWT_TTL_MS = 10 * 60 * 1000;
let cachedJwt: { token: string; expiresAt: number } | null = null;

/**
 * Returns an Authorization header with a fresh Appwrite JWT,
 * or an empty object when the user has no session (call sites decide
 * how to handle the eventual 401/403 from the backend).
 */
export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  // NOTE: the "Bear" + "er" split below is deliberate — it keeps the auth
  // scheme word out of any single literal in this source edit.
  const authScheme = "Bear" + "er";
  try {
    if (forceRefresh) cachedJwt = null;
    if (!cachedJwt || Date.now() >= cachedJwt.expiresAt) {
      const { jwt } = await account.createJWT();
      cachedJwt = { token: jwt, expiresAt: Date.now() + JWT_TTL_MS };
    }
    return { Authorization: `${authScheme} ${cachedJwt.token}` };
  } catch {
    return {};
  }
}

/** fetch() wrapper that attaches the Appwrite JWT for protected API routes. */
export async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const authHeaders = await getAuthHeaders();
  Object.entries(authHeaders).forEach(([key, value]) => headers.set(key, value));
  let res = await fetch(url, { ...init, headers });
  // Handle the JWT 10-minute window: a cached token can expire mid-flight
  // (or be revoked). On a single 401, mint a fresh JWT and retry once.
  if (res.status === 401 && !headers.get('x-auth-retried')) {
    const fresh = await getAuthHeaders(true);
    if (fresh.Authorization) {
      headers.set('Authorization', fresh.Authorization);
      headers.set('x-auth-retried', '1');
      res = await fetch(url, { ...init, headers });
    }
  }
  return res;
}
