import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  // Next writes an AGENTS.md into the repo on dev start unless told not to.
  agentRules: false,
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
        ],
      },
    ];
  },
};

export default config;
