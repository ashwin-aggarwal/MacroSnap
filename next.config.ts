import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // MacroSnap pages are almost entirely per-user and authenticated, so the
  // request-time rendering model is used instead of Cache Components.
  cacheComponents: false,
  experimental: { proxyClientMaxBodySize: "50mb" },
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "heic-convert"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
      {
        // Saved under a friendly name: iOS uses it as the Shortcut's name.
        source: "/log-meal.shortcut",
        headers: [
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "Content-Disposition", value: 'attachment; filename="Log meal.shortcut"' },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
