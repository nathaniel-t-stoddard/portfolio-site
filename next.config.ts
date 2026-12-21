import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  async rewrites() {
    const local = !process.env.VERCEL && process.env.ROLLCALL_LOCAL === "1";
    return [
      ...(local
        ? [
            {
              source: "/rollcall/api",
              has: [
                {
                  type: "query" as const,
                  key: "source",
                  value: "(?:config|neon)",
                },
              ],
              destination: "https://rollcall-nts.vercel.app/api",
            },
          ]
        : []),
      { source: "/rollcall", destination: "/rollcall/index.html" },
      {
        source: "/rollcall/api",
        destination: local
          ? "http://127.0.0.1:8136/api"
          : "https://rollcall-nts.vercel.app/api",
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
