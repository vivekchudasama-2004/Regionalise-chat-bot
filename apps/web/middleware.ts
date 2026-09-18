import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySession } from '@/shared/lib/auth/session';

// Paths that require authentication
const protectedPaths = [
    '/dashboard',
    '/chat',
    '/reports',
    '/hospitals',
    '/admin'
];

// Paths that are public (auth not required)
const publicPaths = [
    '/',
    '/login',
    '/signup',
    '/reset-password'
];

export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Check if the path is protected
    const isProtected = protectedPaths.some(path => pathname.startsWith(path));

    // Verify the HMAC-signed session cookie minted by /api/auth/session.
    // A forged or client-written `session=1` value fails verification —
    // existence alone is never trusted.
    const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const sessionUserId = await verifySession(raw);

    // Redirect to login if accessing protected route without a valid session
    if (isProtected && !sessionUserId) {
        const url = new URL('/login', request.url);
        url.searchParams.set('redirect', pathname);
        return NextResponse.redirect(url);
    }

    // Redirect to dashboard if accessing auth pages while logged in
    if (sessionUserId && (pathname === '/login' || pathname === '/signup')) {
        return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - api (API routes)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         */
        '/((?!api|_next/static|_next/image|favicon.ico).*)',
    ],
};
