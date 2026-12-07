/**
 * The release the site is running, for the footer and /api/health.
 *
 * The server builds each release in a folder named after its tag (/opt/league-desk/releases/v0.1.14, see
 * deploy/deploy.sh) and starts from there, so the folder name is the version. RELEASE_TAG overrides it; anywhere
 * else (a PC running npm run dev) it's "dev".
 */
import { realpathSync } from "node:fs";
import { basename } from "node:path";

const TAG = /^v\d+\.\d+\.\d+$/;

export function versionFrom(dir: string, env: string | undefined): string {
  if (env && TAG.test(env.trim())) return env.trim();
  const b = basename(dir);
  return TAG.test(b) ? b : "dev";
}

let cached: string | null = null;

export function appVersion(): string {
  if (cached) return cached;
  let dir = process.cwd();
  try {
    dir = realpathSync(dir);
  } catch {
    // keep cwd as given
  }
  cached = versionFrom(dir, process.env.RELEASE_TAG);
  return cached;
}
