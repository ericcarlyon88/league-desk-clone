/**
 * Everything specific to one league lives in a JSON file under leagues/, chosen with LEAGUE (its slug).
 * A second league (e.g. a family league) is a new file plus its own database, import and deploy; no code changes.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM, 24-hour");
const day = z.number().int().min(0).max(6);

export const LeagueConfig = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  siteName: z.string().min(1),
  leagueName: z.string().min(1),
  tagline: z.string(),
  espnLeagueId: z.string().regex(/^\d+$/),
  firstSeason: z.number().int().min(2000),
  timezone: z.string().min(1),
  colors: z.object({ ink: z.string(), paper: z.string(), accent: z.string() }),
  /**
   * People with more than one ESPN account. Every team owned by a `from` member is shown under the `into` member,
   * on every page and in every import. `name` (optional) fixes the display name.
   */
  ownerMerges: z
    .array(
      z.object({
        into: z.string().regex(/^\{[0-9A-F-]{36}\}$/i, "an ESPN member id like {XXXXXXXX-...}"),
        from: z.array(z.string().regex(/^\{[0-9A-F-]{36}\}$/i)).min(1),
        name: z.string().min(1).optional(),
        note: z.string().optional(),
      }),
    )
    .default([]),
  /** Display names to use instead of ESPN's, by ESPN member id (e.g. fixing capitals). Imports never undo them. */
  ownerNames: z.record(z.string().regex(/^\{[0-9A-F-]{36}\}$/i, "an ESPN member id like {XXXXXXXX-...}"), z.string().min(1)).default({}),
  /**
   * Playoff round names, first round to final. A season with fewer rounds uses the last ones (the final is always
   * the last name). `short` is the label on the week rail.
   */
  playoffRounds: z
    .array(z.object({ name: z.string().min(1), short: z.string().min(1).max(5) }))
    .default([
      { name: "Quarterfinals", short: "QF" },
      { name: "Semifinals", short: "SF" },
      { name: "Final", short: "FINAL" },
    ]),
  schedules: z.array(
    z.object({
      type: z.string().min(1),
      label: z.string().min(1),
      draftDay: day,
      draftTime: time,
      publishDay: day,
      publishTime: time,
      firstWeek: z.number().int().min(1),
      lastWeek: z.number().int().min(1).nullable(),
    }),
  ),
});
export type LeagueConfig = z.infer<typeof LeagueConfig>;

export const DEFAULT_LEAGUE = "league-of-champs";

export function loadLeagueConfig(slug = process.env.LEAGUE || DEFAULT_LEAGUE, root = process.cwd()): LeagueConfig {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Bad LEAGUE value: ${slug}`);
  const file = path.join(root, "leagues", `${slug}.json`);
  return LeagueConfig.parse(JSON.parse(readFileSync(file, "utf8")));
}

let cached: LeagueConfig | undefined;
export function league(): LeagueConfig {
  cached ??= loadLeagueConfig();
  return cached;
}
