import type { NextConfig } from "next";

// Security headers applied to every route. A strict CSP is deliberately not
// set yet — it needs nonce plumbing across all pages to avoid breaking
// inline scripts; add it once the app can be regression-tested.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(self)",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      // Appwrite avatars / storage file previews
      { protocol: "https", hostname: "**.appwrite.global" },
      { protocol: "https", hostname: "**.cloud.appwrite.io" },
    ],
  },
};

export default nextConfig;
