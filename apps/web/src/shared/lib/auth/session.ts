/**
 * HMAC-signed session cookie (Web Crypto — runs in edge middleware AND
 * node route handlers).
 *
 * The old `session=1` cookie was client-writable: anyone could forge it and
 * pass the middleware existence check. Now the value is `userId.signature`
 * where signature = HMAC-SHA256(SESSION_HMAC_SECRET, userId). Middleware
 * verifies the signature; only /api/auth/session (which verifies the
 * Appwrite JWT first) can mint one.
 */

export const SESSION_COOKIE_NAME = "session";
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function b64urlEncode(bytes: Uint8Array): string {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array {
    const padded = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

async function importKey(secret: string): Promise<CryptoKey> {
    return crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"]
    );
}

function getSecret(): string | null {
    const s = process.env.SESSION_HMAC_SECRET;
    return s && s.length >= 32 ? s : null;
}

/** Mint `userId.signature`. Returns null when no usable secret is set. */
export async function signSession(userId: string): Promise<string | null> {
    const secret = getSecret();
    if (!secret || !userId || userId.includes(".")) return null;
    const key = await importKey(secret);
    const sig = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(userId)
    );
    return `${userId}.${b64urlEncode(new Uint8Array(sig))}`;
}

function getSignatureBytes(value: string): Uint8Array {
    const dot = value.lastIndexOf(".");
    if (dot <= 0) throw new Error("malformed session value");
    return b64urlDecode(value.slice(dot + 1));
}

function getUserId(value: string): string {
    const dot = value.lastIndexOf(".");
    return dot > 0 ? value.slice(0, dot) : "";
}

/**
 * Verify a cookie value; returns the userId or null.
 * Null secret = fail closed in production, dev-only warning fallback.
 *
 * NOTE: signature and data MUST be copied into a fresh ArrayBuffer-backed
 * Uint8Array before passing to crypto.subtle.verify. TS 5.7+ types
 * `Uint8Array` as `Uint8Array<ArrayBufferLike>`, whose `buffer` may be a
 * `SharedArrayBuffer`; SubtleCrypto.verify rejects those at runtime, so the
 * lib's BufferSource parameter requires a plain ArrayBuffer. Copying also
 * strips any byte offset/length from a view over a larger buffer.
 */
export async function verifySession(value: string | undefined | null): Promise<string | null> {
    if (!value) return null;
    const secret = getSecret();
    if (!secret) {
        if (process.env.NODE_ENV === "production") return null;
        console.warn(
            "[session] SESSION_HMAC_SECRET missing (min 32 chars) — dev-only unsigned fallback"
        );
        return value ? "__dev__" : null;
    }

    let sig: Uint8Array;
    try {
        sig = getSignatureBytes(value);
    } catch {
        return null;
    }
    const key = await importKey(secret);
    const data = new TextEncoder().encode(getUserId(value));

    // ArrayBuffer-backed copies satisfy BufferSource for both signature and data.
    const sigCopy = new Uint8Array(sig.length);
    sigCopy.set(sig);
    const dataCopy = new Uint8Array(data.length);
    dataCopy.set(data);

    const ok = await crypto.subtle.verify("HMAC", key, sigCopy, dataCopy);
    return ok ? getUserId(value) : null;
}
