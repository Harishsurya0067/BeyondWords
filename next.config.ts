import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["three"],
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/admin/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Cache-Control", value: "no-store, private" },
      ],
    },
    {
      source: "/api/admin/:path*",
      headers: [
        { key: "Cache-Control", value: "no-store, private" },
      ],
    },
  ],
};

export default nextConfig;
