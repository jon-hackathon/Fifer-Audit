import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone output for Docker — minimal production image
  output: "standalone",

  // Ensure server-side packages are not bundled into the client
  serverExternalPackages: ["pino", "pino-pretty", "bullmq", "ioredis", "pdf-parse"],

  // Expose non-secret env vars to the client bundle
  env: {
    APP_VERSION: process.env.APP_VERSION ?? "dev",
  },

  // Strict security headers
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
