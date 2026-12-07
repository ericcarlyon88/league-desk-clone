/**
 * Hand-checked starters for sides ESPN's pre-2018 history left short (see scripts/lineup-gaps.ts --checklist).
 *
 * The rule is strict: a side's fills are used only when the ESPN starters plus the fills add up exactly to the
 * side's ESPN score. Otherwise nothing from that side is used and the side stays marked incomplete.
 */
import { toCenti } from "@/lib/points";

export const FILL_POSITIONS = ["QB", "RB", "WR", "TE", "K", "D/ST"] as const;
export type FillPosition = (typeof FILL_POSITIONS)[number];

/** One line of lineup-fill.csv after parsing. */
export type FillLine = {
  line: number;
  season: number;
  week: number;
  clubId: number;
  playerName: string | null;
  position: FillPosition | null;
  pointsCenti: number | null;
  notOnEspn: boolean;
  note: string | null;
};

/** All the lines for one team-week. */
export type SideFill = { season: number; week: number; clubId: number; lines: FillLine[] };

export const sideKey = (season: number, week: number, clubId: number) => `${season}:${week}:${clubId}`;

/** RFC 4180-ish CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

/** Points as typed: "12", "-3", "7.5", "10.25". More than two decimals is refused, never rounded. */
export function parsePoints(s: string): number | null {
  const t = s.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return toCenti(Number(t));
}

const NOT_ON_ESPN = /not\s+on\s+espn/i;

/** Reads lineup-fill.csv. Lines with no player and no note are blank rows of the template and are skipped. */
export function parseFillSheet(text: string): { sides: SideFill[]; errors: string[] } {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const errors: string[] = [];
  const header = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const need = ["season", "week", "club_id", "player_name", "position", "points", "notes"];
  const absent = need.filter((n) => col(n) < 0);
  if (absent.length) return { sides: [], errors: [`The sheet has no ${absent.join(", ")} column`] };

  const sides = new Map<string, SideFill>();
  rows.forEach((r, i) => {
    const line = i + 2;
    const get = (name: string) => (r[col(name)] ?? "").trim();
    const season = Number(get("season"));
    const week = Number(get("week"));
    const clubId = Number(get("club_id"));
    if (!Number.isInteger(season) || !Number.isInteger(week) || !Number.isInteger(clubId) || !season || !week || !clubId) {
      errors.push(`Line ${line}: season, week and club_id must be whole numbers`);
      return;
    }
    const name = get("player_name") || null;
    const note = get("notes") || null;
    const posText = get("position").toUpperCase().replace(/^DST$|^DEF$|^D$/, "D/ST");
    const pointsText = get("points");
    const notOnEspn = Boolean(note && NOT_ON_ESPN.test(note));
    if (!name && !notOnEspn) return; // untouched template line (it may still carry the suggested position)
    let position: FillPosition | null = null;
    let pointsCenti: number | null = null;
    if (name) {
      position = (FILL_POSITIONS as readonly string[]).includes(posText) ? (posText as FillPosition) : null;
      pointsCenti = parsePoints(pointsText);
      if (!position) errors.push(`Line ${line}: ${name}: position must be one of ${FILL_POSITIONS.join(", ")}`);
      if (pointsCenti === null) errors.push(`Line ${line}: ${name}: points "${pointsText}" is not a number with at most two decimals`);
      if (!position || pointsCenti === null) return;
    }
    const key = sideKey(season, week, clubId);
    const side = sides.get(key) ?? { season, week, clubId, lines: [] };
    side.lines.push({ line, season, week, clubId, playerName: name, position, pointsCenti, notOnEspn: notOnEspn && !name, note });
    sides.set(key, side);
  });
  return { sides: [...sides.values()], errors };
}

/**
 * Whether a side's fills close its gap exactly. `espnStartersCenti` is what ESPN's own starters add up to.
 * A side marked "not on ESPN" with no players is a valid answer that changes nothing.
 */
export function checkSide(
  scoreCenti: number,
  espnStartersCenti: number,
  players: { playerName: string; pointsCenti: number }[],
): { ok: true } | { ok: false; reason: string } {
  if (!players.length) return { ok: false, reason: "no players listed" };
  const names = players.map((p) => p.playerName.toLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, reason: "the same player is listed twice" };
  const missing = scoreCenti - espnStartersCenti;
  const filled = players.reduce((a, p) => a + p.pointsCenti, 0);
  if (missing === 0) return { ok: false, reason: "this side already adds up; nothing is missing" };
  if (filled !== missing) {
    return { ok: false, reason: `players add up to ${(filled / 100).toFixed(2)}, but ${(missing / 100).toFixed(2)} is missing` };
  }
  return { ok: true };
}
