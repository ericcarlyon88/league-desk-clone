import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  // Next writes an AGENTS.md into the repo on dev start unless told not to.
  agentRules: false,
  // Admin › Team logos takes a batch of SVG files in one upload (each under 200 KB).
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  // Basic hardening on every response: no framing by other sites, no type sniffing, no full URLs sent to other sites.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Keep every page out of search results (robots.txt alone doesn't stop a linked page being listed).
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default config;
