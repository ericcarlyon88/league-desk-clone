/** Saves raw ESPN responses under data/espn-raw/<season>/ so imports can be replayed and audited. */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const RAW_DIR = path.join(process.cwd(), "data", "espn-raw");

export function rawPath(season: number, name: string, root = RAW_DIR): string {
  return path.join(root, String(season), `${name}.json`);
}

export async function saveRaw(season: number, name: string, text: string, root = RAW_DIR) {
  const file = rawPath(season, name, root);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
  return { path: path.relative(process.cwd(), file), sha256: createHash("sha256").update(text).digest("hex") };
}

export async function loadRaw(season: number, name: string, root = RAW_DIR): Promise<unknown> {
  const parsed: unknown = JSON.parse(await readFile(rawPath(season, name, root), "utf8"));
  return Array.isArray(parsed) ? parsed[0] : parsed;
}
