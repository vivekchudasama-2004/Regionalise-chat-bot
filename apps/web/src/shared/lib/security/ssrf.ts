/**
 * SSRF guard for server-side fetching of user-supplied URLs.
 *
 * Policy: https-only, hostname allowlist (Appwrite storage hosts), hard
 * block on private/loopback/link-local IPs and cloud metadata endpoints,
 * no redirect hops off-allowlist, 5 MB / 5 s fetch caps enforced by the
 * caller via fetchWithLimits.
 */

const ALLOWED_HOST_SUFFIXES = [
    ".appwrite.global",
    ".cloud.appwrite.io",
];

// Exact hostnames may be added via env (comma-separated) without code change,
// e.g. a self-hosted Appwrite domain.
function extraAllowedHosts(): string[] {
    return (process.env.SSRF_ALLOWED_HOSTS || "")
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
}

function isPrivateHostname(hostname: string): boolean {
    const h = hostname.toLowerCase();
    // Cloud metadata endpoints + localhost spellings.
    if (
        h === "localhost" ||
        h === "metadata.google.internal" ||
        h === "metadata.google.com" ||
        h.endsWith(".internal") ||
        h.endsWith(".local")
    ) {
        return true;
    }
    // IPv4 literal check (incl. decimal/octal forms resolved by URL parser).
    const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (v4) {
        const [a, b] = [Number(v4[1]), Number(v4[2])];
        if (v4.slice(1).some((o) => Number(o) > 255)) return true; // malformed
        return (
            a === 10 ||
            a === 127 ||
            (a === 169 && b === 254) || // link-local / cloud metadata
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            a === 0
        );
    }
    // IPv6 loopback / link-local / unique-local.
    if (h === "::1" || h === "[::1]") return true;
    const bare = h.replace(/^\[|\]$/g, "");
    if (
        bare === "::1" ||
        bare.startsWith("fe80:") ||
        bare.startsWith("fc") ||
        bare.startsWith("fd")
    ) {
        return true;
    }
    return false;
}

export function isUrlAllowed(raw: string): boolean {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return false;
    }
    // https only — no http, file://, gopher, or other schemes.
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false; // no credentialed URLs
    const hostname = url.hostname.toLowerCase();
    if (!hostname || isPrivateHostname(hostname)) return false;

    const allowed = [...ALLOWED_HOST_SUFFIXES, ...extraAllowedHosts()];
    return allowed.some((suffixOrHost) => {
        if (suffixOrHost.startsWith(".")) {
            return hostname.endsWith(suffixOrHost);
        }
        return hostname === suffixOrHost;
    });
}

export interface FetchLimits {
    maxBytes: number;
    timeoutMs: number;
}

/**
 * Fetch text with a hard timeout and byte cap. Redirects are followed
 * manually (max 3) and every hop is re-validated against the allowlist,
 * since fetch() would otherwise follow a 302 to an internal target.
 */
export async function fetchWithLimits(url: string, limits: FetchLimits): Promise<string> {
    let current = url;
    for (let hop = 0; hop <= 3; hop++) {
        if (!isUrlAllowed(current)) {
            throw new Error("URL not allowed");
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
        let res: Response;
        try {
            res = await fetch(current, {
                signal: controller.signal,
                redirect: "manual",
            });
        } finally {
            clearTimeout(timer);
        }

        if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
            current = new URL(res.headers.get("location")!, current).toString();
            await res.arrayBuffer().catch(() => null); // drain socket
            continue;
        }

        if (!res.ok) {
            throw new Error(`Upstream status ${res.status}`);
        }

        // Pre-check content-length when advertised (still enforced below).
        const declared = Number(res.headers.get("content-length") || "0");
        if (declared > limits.maxBytes) {
            await res.arrayBuffer().catch(() => null);
            throw new Error("File too large");
        }

        // Stream with an enforced byte cap — never buffer unbounded.
        const reader = res.body?.getReader();
        if (!reader) {
            const text = await res.text();
            if (text.length > limits.maxBytes) throw new Error("File too large");
            return text;
        }
        const chunks: Uint8Array[] = [];
        let received = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            received += value.byteLength;
            if (received > limits.maxBytes) {
                await reader.cancel().catch(() => null);
                throw new Error("File too large");
            }
            chunks.push(value);
        }
        const merged = new Uint8Array(received);
        let offset = 0;
        for (const c of chunks) {
            merged.set(c, offset);
            offset += c.byteLength;
        }
        return new TextDecoder().decode(merged);
    }
    throw new Error("Too many redirects");
}
