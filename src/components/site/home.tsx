/**
 * Home page blocks from the v3 redesign (Dec 2026): the ESPN verified badge, the playoff picture (race, seeds,
 * bracket or final), and new hardware grouped by award. Every number comes from the league model or the
 * verified grants; nothing is recomputed beyond counting and ordering.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { League, SeasonInfo } from "@/lib/site/model";
import type { StandingRow } from "@/lib/site/derive";
import { finishLabel, playoffRounds } from "@/lib/site/derive";
import { pct, pts, record } from "@/lib/site/format";
import type { Clinch } from "@/lib/analytics/clinch";
import { byeCount } from "@/lib/analytics/playoff-odds";
import type { SeasonOdds } from "@/lib/site/odds";
import type { Holding } from "@/lib/hardware/holdings";
import { asStep, heldMark, type HardwareLook } from "@/lib/hardware/display";
import { bannerFor } from "@/lib/hardware/banners";
import { BannerMark } from "@/components/hardware/BannerMark";
import { FlipMark } from "@/components/hardware/FlipMark";
import { HeldPoints } from "@/components/hardware/HeldPoints";
import { TeamLogo } from "./TeamLogo";
import { EmptyState, Sec, TeamWho } from "./ui";
import { Tide } from "./moments";

/** "ESPN verified through week 14": the accuracy promise, beside the page title. */
export function VerifiedBadge({ s, espnLeagueId }: { s: SeasonInfo; espnLeagueId: string | number | null | undefined }) {
  if (!espnLeagueId || !s.decidedThrough) return null;
  return (
    <span className="vbadge" title={`Every score on this page matches ESPN league ${espnLeagueId}${s.verifiedAt ? `, last checked ${s.verifiedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}.`}>
      <svg viewBox="0 0 16 16" aria-hidden>
        <path d="M8 1.5 13.5 4v4c0 3-2.4 5.4-5.5 6.5C4.9 13.4 2.5 11 2.5 8V4L8 1.5Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="m5.5 8.2 1.7 1.7 3.3-3.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
      {s.complete ? "ESPN verified · final" : `ESPN verified · through week ${s.decidedThrough}`}
    </span>
  );
}

/** One compact team line: seed, logo, name over owner, and a right-hand cell. */
function SeedRow({ L, year, seed, clubId, right, tag, cut }: { L: League; year: number; seed: number; clubId: number; right?: ReactNode; tag?: ReactNode; cut?: boolean }) {
  const t = L.team(year, clubId);
  return (
    <li className={cut ? "pp-row cut" : "pp-row"}>
      <span className="pp-seed">{seed}</span>
      <TeamWho L={L} season={year} clubId={clubId} size={24} sub={tag ? <>{t?.ownerName}{" · "}{tag}</> : undefined} />
      <span className="pp-r">{right}</span>
    </li>
  );
}

/**
 * The playoff picture, in the state the season is in:
 * - finished: the top three;
 * - bracket under way: each round played so far, and the next round's games once ESPN has them;
 * - regular season over, bracket not started: the seeds, byes and first-round pairings;
 * - in the race (chances available): clinch counts and the teams around the cut line;
 * - too early for chances: a short note.
 */
export function PlayoffPicture({ L, s, table, clinch, odds, more: moreLink }: { L: League; s: SeasonInfo; table: StandingRow[]; clinch: Map<number, Clinch>; odds: SeasonOdds | null; /** Where "Full bracket" points (the Playoffs page by default). */ more?: { href: string; label: string } }) {
  const year = s.year;
  const rounds = playoffRounds(L, year);
  const byes = byeCount(s.playoffTeams);
  const seeds = table.filter((r) => r.rank <= s.playoffTeams).sort((a, b) => a.rank - b.rank);
  const recordOf = (r: StandingRow) => record(r.stats.wins, r.stats.losses, r.stats.ties);
  const more = moreLink ?? { href: "/playoffs", label: "Playoffs page" };

  if (s.complete) {
    return (
      <Sec id="champs" title="How it ended" more={more}>
        <ol className="pp-list">
          {L.teamsOf(year)
            .filter((t) => (t.finalRank ?? 99) <= 3)
            .sort((a, b) => a.finalRank! - b.finalRank!)
            .map((t) => (
              <SeedRow key={t.clubId} L={L} year={year} seed={t.finalRank!} clubId={t.clubId} right={<span className="pp-fin">{finishLabel(t, s)}</span>} />
            ))}
        </ol>
      </Sec>
    );
  }

  const seedOf = new Map(table.map((r) => [r.team.clubId, r.rank]));
  const nextWeek = s.decidedThrough + 1;
  const upcoming = L.schedule.filter((g) => g.season === year && g.isPlayoff && g.matchupPeriod === nextWeek && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null));

  if (rounds.length) {
    return (
      <Sec id="champs" title="Playoff picture" more={more} note={`Winners bracket through week ${s.decidedThrough}.`}>
        <div className="pp-rounds">
          {rounds.map((r) => (
            <div key={r.week} className="pp-round">
              <h3>{r.label} · week {r.week}</h3>
              <ul className="pp-games">
                {r.games.map((g) =>
                  g.awayClubId === null ? (
                    <li key={`bye-${g.homeClubId}`} className="pp-game bye">
                      <GameLine L={L} year={year} clubId={g.homeClubId} seed={seedOf.get(g.homeClubId)} right={<span className="tag">Bye</span>} />
                    </li>
                  ) : (
                    <li key={`${g.homeClubId}-${g.awayClubId}`} className="pp-game">
                      {([["home", g.homeClubId, g.homePointsCenti], ["away", g.awayClubId, g.awayPointsCenti]] as const).map(([side, club, score]) => (
                        <GameLine key={side} L={L} year={year} clubId={club} seed={seedOf.get(club)} won={g.winner === side} lost={g.winner !== side && g.winner !== "undecided"} right={g.winner === "undecided" ? "—" : pts(score)} />
                      ))}
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
          {upcoming.length > 0 && (
            <div className="pp-round next">
              <h3>Next · week {nextWeek}</h3>
              <ul className="pp-games">
                {upcoming.map((g) => (
                  <li key={`${g.homeClubId}-${g.awayClubId}`} className="pp-game">
                    <GameLine L={L} year={year} clubId={g.homeClubId} seed={seedOf.get(g.homeClubId)} right="—" />
                    <GameLine L={L} year={year} clubId={g.awayClubId!} seed={seedOf.get(g.awayClubId!)} right="—" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Sec>
    );
  }

  if (s.standingsThrough >= s.regularWeeks && seeds.length) {
    // The field is set. First-round games come from ESPN's schedule when it has them; otherwise they're paired by seed
    // (highest remaining against lowest), and the note says so.
    const fromEspn = upcoming.length > 0;
    const open = seeds.slice(byes);
    const pairs: [number, number][] = fromEspn
      ? upcoming.map((g) => [g.homeClubId, g.awayClubId!])
      : Array.from({ length: Math.floor(open.length / 2) }, (_, i) => [open[i]!.team.clubId, open[open.length - 1 - i]!.team.clubId]);
    return (
      <Sec id="champs" title="Playoff picture" more={more} note={`The ${s.playoffTeams}-team field is set.${byes ? ` Seeds 1${byes > 1 ? `–${byes}` : ""} have a bye.` : ""}`}>
        <ol className="pp-list" aria-label="Playoff seeds">
          {seeds.map((r) => {
            const tag = r.rank <= byes ? "Bye" : clinch.get(r.team.clubId)?.division ? "Division" : null;
            return <SeedRow key={r.team.clubId} L={L} year={year} seed={r.rank} clubId={r.team.clubId} right={<span className="num">{recordOf(r)}</span>} tag={tag ? <span className={r.rank <= byes ? "pp-bye" : "pp-div"}>{tag === "Bye" ? "First-round bye" : "Division winner"}</span> : undefined} />;
          })}
        </ol>
        {pairs.length > 0 && (
          <div className="pp-round next">
            <h3>{fromEspn ? `First round · week ${nextWeek}` : `First round · by seed`}</h3>
            <ul className="pp-games">
              {pairs.map(([a, b]) => (
                <li key={`${a}-${b}`} className="pp-game">
                  <GameLine L={L} year={year} clubId={a} seed={seedOf.get(a)} right="—" />
                  <GameLine L={L} year={year} clubId={b} seed={seedOf.get(b)} right="—" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sec>
    );
  }

  if (odds) {
    // The race: how many places are settled, and the teams either side of the cut line.
    const n = s.playoffTeams;
    const clinched = table.filter((r) => clinch.get(r.team.clubId)?.playoffs === "clinched").length;
    const out = table.filter((r) => clinch.get(r.team.clubId)?.playoffs === "eliminated").length;
    const around = table.filter((r) => r.rank >= n - 1 && r.rank <= n + 2);
    return (
      <Sec id="champs" title="Playoff picture" more={moreLink ?? { href: "/playoffs", label: "Playoffs page" }} note={`From 20,000 simulated finishes, through week ${s.standingsThrough}.`}>
        <dl className="pp-sum">
          <div><dt>Clinched</dt><dd className="num">{clinched}</dd></div>
          <div><dt>Alive</dt><dd className="num">{table.length - clinched - out}</dd></div>
          <div><dt>Eliminated</dt><dd className="num">{out}</dd></div>
        </dl>
        <h3 className="pp-h">On the bubble</h3>
        <ol className="pp-list" aria-label="Teams around the playoff line">
          {around.map((r) => {
            const o = odds.odds.find((x) => x.clubId === r.team.clubId);
            return <SeedRow key={r.team.clubId} L={L} year={year} seed={r.rank} clubId={r.team.clubId} cut={r.rank === n} right={o ? <Tide p={o.playoffs} text={pct(o.playoffs, o.inEveryRun || o.outEveryRun)} label="Playoff chance" /> : <span className="num">{recordOf(r)}</span>} />;
          })}
        </ol>
      </Sec>
    );
  }

  return (
    <Sec id="champs" title="Playoff picture">
      <EmptyState title="Chances start at week 8">Before then there isn&apos;t enough scoring to say much. The standings tell the story so far.</EmptyState>
    </Sec>
  );
}

function GameLine({ L, year, clubId, seed, right, won, lost }: { L: League; year: number; clubId: number; seed?: number; right: ReactNode; won?: boolean; lost?: boolean }) {
  const t = L.team(year, clubId);
  return (
    <div className={`pp-line${won ? " won" : ""}${lost ? " lost" : ""}`}>
      <span className="pp-seed">{seed ?? ""}</span>
      <TeamLogo L={L} name={t?.name ?? ""} size={20} />
      <b>{t?.name ?? "—"}</b>
      <span className="num">{right}</span>
    </div>
  );
}

type HardwareGroup = { key: string; first: Holding; all: Holding[] };

/** Newest grants grouped by award, season and week, so a batch (eight All-League picks) is one card. */
export function groupHoldings(holdings: Holding[], max: number): HardwareGroup[] {
  const out: HardwareGroup[] = [];
  const by = new Map<string, HardwareGroup>();
  for (const h of holdings) {
    const key = `${h.awardId}|${h.step ?? ""}|${h.season}|${h.week ?? ""}`;
    const g = by.get(key);
    if (g) {
      g.all.push(h);
      continue;
    }
    if (out.length >= max) continue;
    const ng = { key, first: h, all: [h] };
    by.set(key, ng);
    out.push(ng);
  }
  return out;
}

/** New hardware: one card per award batch, with every team that received it. */
export function HardwareGroups({ L, look, holdings }: { L: League; look: HardwareLook; holdings: Holding[] }) {
  // Look at the newest 60 grants so a big batch is counted in full, then show the six newest batches.
  const groups = groupHoldings(holdings.slice(0, 60), 6);
  return (
    <Sec id="hardware" title="New hardware" more={{ href: "/hardware", label: "The catalog" }} note="Awarded automatically from verified results. Trophies are permanent.">
      {groups.length ? (
        <div className="hwg-grid">
          {groups.map(({ key, first: h, all }) => {
            const banner = bannerFor(L, h, holdings, look.bannerColors);
            const when = h.week ? `${h.season} · week ${h.week}` : String(h.season);
            // Teams in grant order, each once, with how many of this batch it received.
            const teams = new Map<string, { name: string; n: number; reasons: string[] }>();
            for (const x of all) {
              const name = L.team(x.season, x.clubId)?.name ?? L.owner(x.ownerId)?.name ?? "—";
              const t = teams.get(name) ?? { name, n: 0, reasons: [] };
              t.n++;
              t.reasons.push(x.reason);
              teams.set(name, t);
            }
            return (
              <article key={key} className="hwg">
                <div className="hwg-mark">
                  {banner ? <BannerMark banner={banner} width={56} /> : <FlipMark {...heldMark(look, h.award, { points: h.points, step: asStep(h.step), width: 64 })} />}
                </div>
                <div className="hwg-body">
                  <h3>
                    {h.award.name}
                    {all.length > 1 && <span className="hwg-n num">×{all.length}</span>}
                  </h3>
                  <p className="hwg-when">
                    {when}
                    <HeldPoints look={look} points={h.points} suffix={all.length > 1 ? " each" : undefined} />
                  </p>
                  <ul className="hwg-teams">
                    {[...teams.values()].map((t) => (
                      <li key={t.name} title={t.reasons.join("\n")}>
                        {t.name}
                        {t.n > 1 && <span className="num"> ×{t.n}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No hardware awarded yet">Trophies appear here as soon as the award rules run on verified results.</EmptyState>
      )}
    </Sec>
  );
}

