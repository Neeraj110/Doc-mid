import type { NextConfig } from "next";

const rawBackendUrl = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1"
).replace(/\/+$/, "");

const backendApiBase = rawBackendUrl.endsWith("/api/v1")
  ? rawBackendUrl
  : `${rawBackendUrl}/api/v1`;

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true, 
  },
  cacheComponents: true, // 
  partialPrefetching: true,
  async rewrites() {
    return [
      {
        source: "/api/v1/auth/:path*",
        destination: `${backendApiBase}/auth/:path*`,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
