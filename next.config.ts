import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Scripts and connections are left open: Next inlines its bootstrap scripts on static pages and
          // RollCall calls Supabase from the browser. These directives block framing, plugins and <base> hijacks.
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; upgrade-insecure-requests",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
      {
        source: "/aml-investigations/_next/static/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/fleet-readiness/_next/static/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/secure-rag/_next/static/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Vite gives these files content-hashed names, so a changed file always gets a new URL.
        source: "/rollcall/assets/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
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
      // The demo exports have no icon of their own, so browsers ask for /favicon.ico.
      { source: "/favicon.ico", destination: "/icon.svg" },
      { source: "/rollcall", destination: "/rollcall/index.html" },
      // The Secure RAG demo is a static export (scripts/secure-rag.mjs): one .html per route.
      // Files (scripts, recordings, RSC payloads) are served before these rewrites apply.
      { source: "/secure-rag", destination: "/secure-rag/index.html" },
      { source: "/secure-rag/:path+", destination: "/secure-rag/:path+.html" },
      // The Fleet demo likewise (scripts/fleet.mjs).
      {
        source: "/fleet-readiness",
        destination: "/fleet-readiness/index.html",
      },
      {
        source: "/fleet-readiness/:path+",
        destination: "/fleet-readiness/:path+.html",
      },
      // The AML demo likewise (scripts/aml.mjs). It has one page per dynamic route, built for
      // the id "_", which reads the case or customer from the address.
      {
        source: "/aml-investigations",
        destination: "/aml-investigations/index.html",
      },
      {
        source: "/aml-investigations/cases/:id",
        destination: "/aml-investigations/cases/_.html",
      },
      {
        source: "/aml-investigations/entities/:id",
        destination: "/aml-investigations/entities/_.html",
      },
      {
        source: "/aml-investigations/:path+",
        destination: "/aml-investigations/:path+.html",
      },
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
