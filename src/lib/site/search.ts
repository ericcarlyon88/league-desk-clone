/**
 * Site search: players, owners, team names and seasons, matched on any word that starts with what was typed
 * ("jef" finds Justin Jefferson). Used by the header search box (/api/search) and the /search page.
 */
import type { League } from "./model";
import type { PlayersData } from "./players";

export type Hit = { kind: "player" | "owner" | "team" | "season"; label: string; sub: string; href: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();

/** 0 = whole name starts with the query, 1 = a word does, -1 = no match. */
function score(name: string, q: string): number {
  const n = norm(name);
  if (n.startsWith(q)) return 0;
  const words = q.split(" ");
  const parts = n.split(" ");
  return words.every((w) => parts.some((p) => p.startsWith(w))) ? 1 : -1;
}

const starts = new WeakMap<PlayersData, Map<number, number>>();
function startsOf(D: PlayersData) {
  let m = starts.get(D);
  if (!m) {
    m = new Map();
    for (const l of D.lines) if (l.started) m.set(l.playerId, (m.get(l.playerId) ?? 0) + 1);
    starts.set(D, m);
  }
  return m;
}

export function search(L: League, D: PlayersData, raw: string, limit = 8): Hit[] {
  const q = norm(raw);
  if (q.length < 2) return [];
  const out: (Hit & { s: number; w: number })[] = [];

  if (/^\d{4}$/.test(q)) {
    const s = L.season(Number(q));
    if (s) out.push({ kind: "season", label: `${s.year} season`, sub: s.complete ? "Finished" : "In progress", href: `/seasons/${s.year}`, s: 0, w: 100 });
  }
  for (const o of L.owners) {
    const s = score(o.name, q);
    if (s >= 0) out.push({ kind: "owner", label: o.name, sub: `Owner · ${o.seasons[0]}–${o.seasons[o.seasons.length - 1]}${o.current ? "" : " · former"}`, href: `/owners/${o.id}`, s, w: 50 });
  }
  const seenTeam = new Set<string>();
  for (const t of [...L.teams].sort((a, b) => b.season - a.season)) {
    const key = `${t.name}|${t.ownerId}`;
    if (seenTeam.has(key)) continue;
    const s = score(t.name, q);
    if (s < 0) continue;
    seenTeam.add(key);
    out.push({ kind: "team", label: t.name, sub: `Team · ${L.owner(t.ownerId)?.name ?? t.ownerName ?? ""} · ${t.season}`, href: `/seasons/${t.season}`, s, w: 30 });
  }
  // Players: weight by how much they started, so the well-known name comes first.
  const started = startsOf(D);
  for (const p of D.info.values()) {
    const s = score(p.name, q);
    if (s < 0) continue;
    const n = started.get(p.id) ?? 0;
    out.push({ kind: "player", label: p.name, sub: `${p.position ?? "Player"} · ${n} ${n === 1 ? "start" : "starts"}`, href: `/players/${p.id}`, s, w: Math.min(49, n / 4) });
  }
  return out
    .sort((a, b) => a.s - b.s || b.w - a.w || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map(({ s: _s, w: _w, ...h }) => h);
}
