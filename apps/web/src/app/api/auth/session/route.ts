import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/shared/lib/api/server";
import {
    SESSION_COOKIE_MAX_AGE,
    SESSION_COOKIE_NAME,
    signSession,
} from "@/shared/lib/auth/session";

/**
 * POST /api/auth/session — mint the HMAC-signed session cookie.
 *
 * Verifies the Appwrite JWT from the Authorization header first; only a valid
 * JWT yields a cookie. The cookie is HttpOnly so page JS (and XSS) can never
 * read or forge it — middleware verifies the HMAC server-side.
 */
export async function POST(req: NextRequest) {
    const userId = await requireUserId(req);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const signed = await signSession(userId);
    if (!signed) {
        // No SESSION_HMAC_SECRET configured — fail closed, never mint
        // an unsigned cookie.
        return NextResponse.json(
            { error: "Session signing unavailable" },
            { status: 503 }
        );
    }
    const res = NextResponse.json({ success: true });
    res.cookies.set(SESSION_COOKIE_NAME, signed, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_COOKIE_MAX_AGE,
        secure: process.env.NODE_ENV === "production",
    });
    return res;
}

/** DELETE /api/auth/session — clear the session cookie on logout. */
export async function DELETE() {
    const res = NextResponse.json({ success: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
        secure: process.env.NODE_ENV === "production",
    });
    return res;
}
