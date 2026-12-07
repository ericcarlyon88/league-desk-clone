import { relabelDivisions, renamedDivision } from "@/lib/hardware/league-names";
import Link from "next/link";
import { isActiveTeamName, logoSrc } from "@/components/site/TeamLogo";
import { getDb } from "@/db/client";
import { league } from "@/config/league";
import { loadHoldings } from "@/lib/data/cached";
import { bannerFor } from "@/lib/hardware/banners";
import { getLeague } from "@/lib/site/model";
import { renderPerpetualTrophy } from "@/components/hardware/perpetual-trophy";
import { TrophyCase, type CaseSet } from "@/components/hardware/TrophyCase";
import { EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trophy case" };

/** The league trophy between the two division trophies; names from the league (divisionNames, trophyName). */
const SETS = () => [
  { key: "east", awardId: "division-banner-east", name: relabelDivisions("East Division Champion"), kind: "division" as const, division: "East", label: renamedDivision("East") },
  { key: "league", awardId: "champion-banner", name: league().trophyName, kind: "league" as const, division: undefined, label: undefined },
  { key: "west", awardId: "division-banner-west", name: relabelDivisions("West Division Champion"), kind: "division" as const, division: "West", label: renamedDivision("West") },
];

/** The perpetual trophies: every champion engraved on a nameplate, from the banner grants. */
export default async function TrophyCasePage() {
  const db = await getDb();
  const L = await getLeague();
  const { holdings } = await loadHoldings(db);
  const sets: CaseSet[] = SETS().map((s) => {
    const list = holdings
      .filter((h) => h.awardId === s.awardId)
      .sort((a, b) => a.season - b.season)
      .flatMap((h) => {
        const b = bannerFor(L, h, holdings);
        if (!b || b.kind === "founder") return [];
        return [{ year: h.season, owner: b.owner ?? "", ownerId: h.ownerId, team: b.team ?? "", logo: b.team ? logoSrc(b.team, { inactive: !isActiveTeamName(L, b.team) }) : undefined, record: b.record ?? "", seed: b.seed ?? null, final: b.final ?? "", titleNo: b.titleNo ?? 1, champion: !!b.champion }];
      });
    const svg = renderPerpetualTrophy(s.kind, list, { uid: `tc${s.key}`, motion: true, league: league().leagueName, title: s.kind === "league" ? league().trophyName : undefined, division: s.division, divisionLabel: s.label });
    return { key: s.key, name: s.name, svg, list, ...(s.label ? { label: s.label } : {}) };
  }).filter((s) => s.key === "league" || s.list.length > 0);

  return (
    <>
      <PageHead
        kicker={`${league().leagueName} · since ${league().firstSeason}`}
        title="Trophy case"
        lede={relabelDivisions("The league trophy between the East and West division trophies. Every winner is engraved on a nameplate, the reigning holders in gold. Owners with three or more titles get a laurel; five or more, an enamel plate with a crown. Tap any plate.")}
      >
        <div className="yearnav">
          <Link className="btn" href="/hardware">The Locker Room</Link>
        </div>
      </PageHead>
      {sets.some((s) => s.list.length) ? (
        <TrophyCase sets={sets} />
      ) : (
        <Sec title="Nothing engraved yet">
          <EmptyState title="No champions yet">Plates are engraved when the award rules run on a verified, finished season.</EmptyState>
        </Sec>
      )}
    </>
  );
}
