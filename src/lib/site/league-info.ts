/**
 * League information from ESPN's own settings for the season (the `settings` stored with each verified season):
 * scoring, lineup, season format, waivers, trades and the draft.
 *
 * Stat names follow ESPN's stat ids as mapped by the open-source espn-api project (PLAYER_STATS_MAP). Ids 8, 28 and
 * 48 are ESPN's yardage-per-point items (passing every 25 yards, rushing every 10, receiving every 10) and 209 is
 * the 1-point safety, from that project's scoring-format table.
 */

type Item = { statId: number; points: number; pointsOverrides?: Record<string, number> };

const STAT: Record<number, { group: Group; label: string }> = {
  8: { group: "Passing", label: "Every 25 passing yards" },
  4: { group: "Passing", label: "Passing touchdown" },
  1: { group: "Passing", label: "Completion" },
  15: { group: "Passing", label: "40+ yard touchdown pass (bonus)" },
  19: { group: "Passing", label: "2-point conversion pass" },
  20: { group: "Passing", label: "Interception thrown" },
  28: { group: "Rushing", label: "Every 10 rushing yards" },
  25: { group: "Rushing", label: "Rushing touchdown" },
  23: { group: "Rushing", label: "Rushing attempt" },
  37: { group: "Rushing", label: "100 to 199 rushing yard game (bonus)" },
  26: { group: "Rushing", label: "2-point conversion run" },
  53: { group: "Receiving", label: "Reception (PPR)" },
  48: { group: "Receiving", label: "Every 10 receiving yards" },
  43: { group: "Receiving", label: "Receiving touchdown" },
  44: { group: "Receiving", label: "2-point conversion catch" },
  72: { group: "Everyone", label: "Fumble lost" },
  63: { group: "Everyone", label: "Fumble recovered for a touchdown" },
  101: { group: "Everyone", label: "Kickoff return touchdown" },
  102: { group: "Everyone", label: "Punt return touchdown" },
  83: { group: "Kicking", label: "Field goal made" },
  201: { group: "Kicking", label: "Field goal of 60+ yards (extra)" },
  85: { group: "Kicking", label: "Field goal missed" },
  86: { group: "Kicking", label: "Extra point made" },
  88: { group: "Kicking", label: "Extra point missed" },
  99: { group: "Defense", label: "Sack" },
  95: { group: "Defense", label: "Interception" },
  96: { group: "Defense", label: "Fumble recovered" },
  106: { group: "Defense", label: "Forced fumble" },
  97: { group: "Defense", label: "Blocked kick" },
  98: { group: "Defense", label: "Safety" },
  209: { group: "Defense", label: "1-point safety" },
  103: { group: "Defense", label: "Interception return touchdown" },
  104: { group: "Defense", label: "Fumble return touchdown" },
  93: { group: "Defense", label: "Blocked kick return touchdown" },
  89: { group: "Points allowed", label: "0 points allowed" },
  90: { group: "Points allowed", label: "1 to 6 points allowed" },
  91: { group: "Points allowed", label: "7 to 13 points allowed" },
  92: { group: "Points allowed", label: "14 to 17 points allowed" },
  123: { group: "Points allowed", label: "28 to 34 points allowed" },
  124: { group: "Points allowed", label: "35 to 45 points allowed" },
  125: { group: "Points allowed", label: "46 or more points allowed" },
  128: { group: "Yards allowed", label: "Under 100 yards allowed" },
  129: { group: "Yards allowed", label: "100 to 199 yards allowed" },
  130: { group: "Yards allowed", label: "200 to 299 yards allowed" },
  132: { group: "Yards allowed", label: "350 to 399 yards allowed" },
  133: { group: "Yards allowed", label: "400 to 449 yards allowed" },
  134: { group: "Yards allowed", label: "450 to 499 yards allowed" },
  135: { group: "Yards allowed", label: "500 to 549 yards allowed" },
  136: { group: "Yards allowed", label: "550 or more yards allowed" },
};
export type Group = "Passing" | "Rushing" | "Receiving" | "Everyone" | "Kicking" | "Defense" | "Points allowed" | "Yards allowed";
export const GROUPS: { key: Group; title: string; note?: string }[] = [
  { key: "Passing", title: "Passing" },
  { key: "Rushing", title: "Rushing" },
  { key: "Receiving", title: "Receiving" },
  { key: "Everyone", title: "Any player", note: "Fumbles and return touchdowns, for whoever makes them." },
  { key: "Kicking", title: "Kicking" },
  { key: "Defense", title: "Defense and special teams (D/ST)" },
  { key: "Points allowed", title: "D/ST: points allowed", note: "Ranges not listed score 0." },
  { key: "Yards allowed", title: "D/ST: yards allowed", note: "Ranges not listed score 0." },
];

const SLOT: Record<string, string> = { "0": "QB", "2": "RB", "4": "WR", "6": "TE", "23": "FLEX (RB, WR or TE)", "16": "D/ST", "17": "K", "20": "Bench", "21": "IR" };
const SLOT_ORDER = ["0", "2", "4", "6", "23", "16", "17", "20", "21"];
const D_ST = "16";

export type ScoringRow = { label: string; points: number };
export type LeagueInfo = {
  year: number;
  name: string | null;
  teams: number | null;
  ppr: boolean;
  scoring: { group: Group; rows: ScoringRow[] }[];
  unknown: number[];
  lineup: { slot: string; count: number }[];
  divisions: string[];
  regularWeeks: number | null;
  playoffTeams: number | null;
  tieRule: string;
  waivers: string[];
  trades: string[];
  draft: string[];
};

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function leagueInfo(year: number, raw: unknown): LeagueInfo | null {
  const st = raw as Record<string, any> | null;
  if (!st?.scoringSettings) return null;
  const items: Item[] = st.scoringSettings.scoringItems ?? [];
  const groups = new Map<Group, ScoringRow[]>();
  const unknown: number[] = [];
  for (const it of items) {
    const meta = STAT[it.statId];
    if (!meta) {
      unknown.push(it.statId);
      continue;
    }
    // Defense items carry their value as a D/ST override; everyone else uses `points`.
    const pts = meta.group === "Defense" || meta.group === "Points allowed" || meta.group === "Yards allowed" ? (it.pointsOverrides?.[D_ST] ?? it.points) : it.points;
    if (!pts) continue;
    const list = groups.get(meta.group) ?? [];
    list.push({ label: meta.label, points: pts });
    groups.set(meta.group, list);
  }
  const order = Object.keys(STAT).map(Number);
  const byLabel = (g: Group) => (a: ScoringRow, b: ScoringRow) => order.findIndex((id) => STAT[id]!.label === a.label) - order.findIndex((id) => STAT[id]!.label === b.label);
  const ros = st.rosterSettings ?? {};
  const counts: Record<string, number> = ros.lineupSlotCounts ?? {};
  const sch = st.scheduleSettings ?? {};
  const acq = st.acquisitionSettings ?? {};
  const tr = st.tradeSettings ?? {};
  const dr = st.draftSettings ?? {};
  const sc = st.scoringSettings;
  const tie =
    sc.matchupTieRule === "SLOT_POINTS" && String(sc.matchupTieRuleBy) === "20"
      ? "A tied regular-season game goes to the team with more bench points."
      : sc.matchupTieRule === "NONE"
        ? "Regular-season games can end in a tie."
        : `Regular-season ties: ESPN rule ${String(sc.matchupTieRule).toLowerCase().replace(/_/g, " ")}.`;
  const playoffTie = sc.playoffMatchupTieRule === "NONE" ? " Playoff ties use ESPN's playoff tiebreaker (higher seed)." : "";
  const dateOf = (ms: number | undefined) => (ms ? new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : null);
  return {
    year,
    name: st.name ?? null,
    teams: st.size ?? null,
    ppr: (items.find((i) => i.statId === 53)?.points ?? 0) === 1,
    scoring: GROUPS.flatMap((g) => (groups.get(g.key)?.length ? [{ group: g.key, rows: groups.get(g.key)!.sort(byLabel(g.key)) }] : [])),
    unknown,
    lineup: SLOT_ORDER.filter((k) => (counts[k] ?? 0) > 0).map((k) => ({ slot: SLOT[k]!, count: counts[k]! })),
    divisions: (sch.divisions ?? []).map((d: { name: string; size: number }) => `${d.name} (${d.size} teams)`),
    regularWeeks: sch.matchupPeriodCount ?? null,
    playoffTeams: sch.playoffTeamCount ?? null,
    tieRule: tie + playoffTie,
    waivers: [
      acq.acquisitionType === "WAIVERS_TRADITIONAL" ? "Traditional waivers (no budget)." : acq.acquisitionType ? `Waivers: ${String(acq.acquisitionType).toLowerCase().replace(/_/g, " ")}.` : "",
      acq.waiverHours ? `Dropped players stay on waivers for ${plural(acq.waiverHours, "hour")}.` : "",
      acq.waiverOrderReset ? "The waiver order resets each week." : "",
      acq.acquisitionLimit === -1 ? "No limit on adds." : acq.acquisitionLimit ? `Up to ${plural(acq.acquisitionLimit, "add")} a season.` : "",
      ros.isBenchUnlimited ? "" : "",
    ].filter(Boolean),
    trades: [
      tr.deadlineDate ? `Trade deadline: ${dateOf(tr.deadlineDate)}.` : "",
      tr.revisionHours ? `Accepted trades wait ${plural(tr.revisionHours, "hour")} before they go through.` : "",
      tr.vetoVotesRequired ? `${plural(tr.vetoVotesRequired, "veto vote")} stop a trade.` : "",
    ].filter(Boolean),
    draft: [
      dr.type ? `${dr.type === "SNAKE" ? "Snake" : dr.type === "AUCTION" ? "Auction" : String(dr.type).toLowerCase()} draft${dr.date ? ` on ${dateOf(dr.date)}` : ""}.` : "",
      dr.keeperCount ? `${plural(dr.keeperCount, "keeper")} a team.` : "No keepers.",
    ].filter(Boolean),
  };
}
