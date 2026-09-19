import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

// Security headers applied to every route. The CSP is intentionally
// script/style-unsafe-inline+unsafe-eval: Next.js fluid + Tailwind runtime
// need them; lockdown comes from frame-ancestors/object/connect allowlists.
// Tighten further with nonces once pages are regression-tested with them.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://maps.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.appwrite.global https://*.cloud.appwrite.io https://maps.gstatic.com https://maps.googleapis.com https://*.googleusercontent.com",
  "connect-src 'self' https://*.appwrite.global https://*.cloud.appwrite.io https://maps.googleapis.com https://generativelanguage.googleapis.com",
  "media-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(self)",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Monorepo root (Health-Assistance/) — Turbopack needs this because a stray
// package-lock.json in C:\Users\vivek (outside the repo) makes it warn:
// "Next.js ignored package-lock.json ... set `turbopack.root`".
const monorepoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  turbopack: {
    root: monorepoRoot,
  },
  // STRUCT-01 note: page views live in src/features/<domain>/*View.tsx
  // (NOT src/pages/ — Next reserves src/pages as the Pages Router and fails
  // the build with "App Router and Pages Router both match path" when both
  // exist). app/<route>/page.tsx files are thin shells importing the view.
  // DS-02: retired IA routes redirect here (not separate redirect pages).
  // Edge-level 308 permanent redirects for retired IA routes —
  // no React mount, no CLS, handled at the edge.
  async redirects() {
    return [
      { source: '/activity', destination: '/dashboard', permanent: true },
      { source: '/data-chat', destination: '/chat', permanent: true },
      { source: '/regional-chat', destination: '/chat', permanent: true },
      { source: '/settings', destination: '/profile', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      // NOTE: no Cache-Control overrides for /_next/static/* or /_next/image/*
      // — Next.js sets its own immutable caching there, and custom values
      // trigger a "can break development behavior" warning in the terminal.
      {
        source: "/static/audio/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, immutable" }],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    remotePatterns: [
      { protocol: "https", hostname: "**.appwrite.global" },
      { protocol: "https", hostname: "**.cloud.appwrite.io" },
      { protocol: "https", hostname: "**.cartocdn.com" },
      { protocol: "https", hostname: "maps.googleapis.com" },
      { protocol: "https", hostname: "maps.gstatic.com" },
      { protocol: "https", hostname: "**.googleusercontent.com" },
      { protocol: "https", hostname: "**.gstatic.com" },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "react-markdown", "remark-gfm", "jspdf", "@react-google-maps/api"],
  },
};

export default nextConfig;
