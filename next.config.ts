import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite ships WASM and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  // Next writes an AGENTS.md into the repo on dev start unless told not to.
  agentRules: false,
};

export default config;
