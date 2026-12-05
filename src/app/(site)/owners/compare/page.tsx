import Link from "next/link";
import { TeamLogo, latestTeamName } from "@/components/site/TeamLogo";
import { getDb } from "@/db/client";
import { getLeague } from "@/lib/site/model";
import { ownerSummaries, type OwnerSummary } from "@/lib/site/owners";
import { pts, record, winPct } from "@/lib/site/format";
import { loadHoldings } from "@/lib/hardware/holdings";
import { finalHonours, getSeasonHonours } from "@/lib/hardware/honours-data";
import { Chip, EmptyState, PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare owners" };

type Row = { label: string; a: string; b: string; better: -1 | 0 | 1 };

/** Two owners side by side: titles, records, hardware, honours and their head-to-head. */
export default async function Compare({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const q = await searchParams;
  const L = await getLeague();
  const db = await getDb();
  const sums = ownerSummaries(L);
  const owners = [...L.owners].sort((x, y) => Number(y.current) - Number(x.current) || x.name.localeCompare(y.name));
  const pick = (v: string | undefined, fallback: number | undefined) => (owners.some((o) => o.id === Number(v)) ? Number(v) : fallback);
  const aId = pick(q.a, owners[0]?.id);
  const bId = pick(q.b, owners.find((o) => o.id !== aId)?.id);
  const A = sums.find((s) => s.ownerId === aId);
  const B = sums.find((s) => s.ownerId === bId);

  const form = (
    <form className="form-row" method="get" style={{ marginTop: 16 }}>
      {(["a", "b"] as const).map((k) => (
        <label key={k} className="field">
          <span>{k === "a" ? "Owner" : "Against"}</span>
          <select name={k} defaultValue={String(k === "a" ? aId : bId)}>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.current ? "" : " (former)"}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button className="btn" type="submit">Compare</button>
    </form>
  );
  if (!A || !B || aId === bId) {
    return (
      <PageHead crumbs={[{ href: "/records?tab=owners", label: "Owners" }, { href: "/owners/compare", label: "Compare" }]} title="Compare owners" lede="Pick two different owners.">
        {form}
        <EmptyState title="Pick two owners" />
      </PageHead>
    );
  }

  const [{ holdings }, honours] = await Promise.all([loadHoldings(db), getSeasonHonours(db)]);
  const trophies = (id: number) => holdings.filter((h) => h.ownerId === id).length;
  const banners = (id: number) => holdings.filter((h) => h.ownerId === id && (h.awardId === "champion-banner" || h.awardId.startsWith("division-banner-"))).length;
  const motys = (id: number) => finalHonours(honours).filter((h) => L.team(h.year, h.moty[0]?.clubId ?? -1)?.ownerId === id).length;
  const pct = (s: OwnerSummary) => (s.reg.games ? (s.reg.w + s.reg.t / 2) / s.reg.games : 0);
  const cmp = (x: number, y: number, low = false): -1 | 0 | 1 => (x === y ? 0 : (low ? x < y : x > y) ? -1 : 1);
  const rows: Row[] = [
    { label: "Titles", a: String(A.titles.length), b: String(B.titles.length), better: cmp(A.titles.length, B.titles.length) },
    { label: "Finals", a: String(A.finals), b: String(B.finals), better: cmp(A.finals, B.finals) },
    { label: "Playoff seasons", a: `${A.playoffs} of ${A.finished}`, b: `${B.playoffs} of ${B.finished}`, better: cmp(A.finished ? A.playoffs / A.finished : 0, B.finished ? B.playoffs / B.finished : 0) },
    { label: "Regular season", a: record(A.reg.w, A.reg.l, A.reg.t), b: record(B.reg.w, B.reg.l, B.reg.t), better: 0 },
    { label: "Win %", a: winPct(A.reg.w, A.reg.l, A.reg.t), b: winPct(B.reg.w, B.reg.l, B.reg.t), better: cmp(pct(A), pct(B)) },
    { label: "Playoff record", a: record(A.post.w, A.post.l, A.post.t), b: record(B.post.w, B.post.l, B.post.t), better: cmp(A.post.w - A.post.l, B.post.w - B.post.l) },
    { label: "Points a game", a: A.reg.games ? pts(Math.round(A.reg.pf / A.reg.games)) : "—", b: B.reg.games ? pts(Math.round(B.reg.pf / B.reg.games)) : "—", better: cmp(A.reg.games ? A.reg.pf / A.reg.games : 0, B.reg.games ? B.reg.pf / B.reg.games : 0) },
    { label: "Banners", a: String(banners(A.ownerId)), b: String(banners(B.ownerId)), better: cmp(banners(A.ownerId), banners(B.ownerId)) },
    { label: "Trophies", a: String(trophies(A.ownerId)), b: String(trophies(B.ownerId)), better: cmp(trophies(A.ownerId), trophies(B.ownerId)) },
    { label: "Manager of the Year", a: String(motys(A.ownerId)), b: String(motys(B.ownerId)), better: cmp(motys(A.ownerId), motys(B.ownerId)) },
    { label: "Sackos", a: String(A.sackos.length), b: String(B.sackos.length), better: cmp(A.sackos.length, B.sackos.length, true) },
  ];
  const h = L.h2h.find((x) => x.ownerId === A.ownerId && x.opponentId === B.ownerId);
  const an = L.owner(A.ownerId)!.name, bn = L.owner(B.ownerId)!.name;
  const head = (id: number, name: string) => (
    <Link className="cmp-who" href={`/owners/${id}`}>
      {latestTeamName(L, id) ? <TeamLogo L={L} name={latestTeamName(L, id)!} size={52} /> : <Chip L={L} ownerId={id} size={48} />}
      <b>{name}</b>
    </Link>
  );

  return (
    <>
      <PageHead crumbs={[{ href: "/records?tab=owners", label: "Owners" }, { href: "/owners/compare", label: "Compare" }]} kicker="Owner vs owner" title={`${an} vs ${bn}`} lede="Two careers side by side. The better number in each row is marked in gold.">
        {form}
      </PageHead>
      {h && (
        <Sec title="Head-to-head" note="Regular season and championship-bracket playoffs.">
          <div className="cmp-h2h">
            <span><b>{h.regular.wins + h.playoffs.wins}</b><small>{an} wins</small></span>
            <span className="vs">–</span>
            <span><b>{h.regular.losses + h.playoffs.losses}</b><small>{bn} wins</small></span>
            {h.regular.ties + h.playoffs.ties > 0 && <span><b>{h.regular.ties + h.playoffs.ties}</b><small>Ties</small></span>}
          </div>
          <p className="tnote">
            Regular season {record(h.regular.wins, h.regular.losses, h.regular.ties)} · playoffs {record(h.playoffs.wins, h.playoffs.losses, h.playoffs.ties)} · points {pts(h.regular.pointsForCenti + h.playoffs.pointsForCenti)} to {pts(h.regular.pointsAgainstCenti + h.playoffs.pointsAgainstCenti)}
          </p>
        </Sec>
      )}
      <Sec title="Careers">
        <div className="cmp">
          <div className="cmp-row cmp-top">
            {head(A.ownerId, an)}
            <span />
            {head(B.ownerId, bn)}
          </div>
          {rows.map((r) => (
            <div key={r.label} className="cmp-row">
              <span className={r.better === -1 ? "v hi" : "v"}>{r.a}</span>
              <span className="k">{r.label}</span>
              <span className={r.better === 1 ? "v hi" : "v"}>{r.b}</span>
            </div>
          ))}
        </div>
      </Sec>
    </>
  );
}
