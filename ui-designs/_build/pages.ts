/** Every page mockup. Each function returns one standalone HTML file. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AWARDS, TIER_LABEL, TIER_ORDER, ringStone, type TierKey } from "../../src/components/hardware/hardware-art";
import {
  ARTICLES,
  AWARD_STATUS,
  BEATS,
  CURRENT,
  FIRST,
  GRANTS,
  LIVE_WEEK,
  OWNERS,
  REG_WEEKS,
  SEASONS,
  SETTINGS,
  beatLabel,
  career,
  finishOf,
  grantPts,
  hardwareScore,
  headToHead,
  loserOf,
  own,
  ordinal,
  playoffOdds,
  season,
  stateOf,
  trophyCount,
  winnerOf,
  type Game,
  type Grant,
  type Season,
} from "./data";
import {
  COLORS,
  TIER_COLOR,
  TYPE_SCALE,
  adminPage,
  chip,
  contrast,
  esc,
  f1,
  mark,
  page,
  pageHead,
  pct,
  sampleNote,
  secHead,
  th,
  tierTag,
  tile,
  who,
} from "./kit";

const __here = dirname(fileURLToPath(import.meta.url));
interface SpecAward {
  id: string;
  name: string;
  tier: TierKey;
  cadence: string;
  desc: string;
  data?: string[];
  shelf: string;
  pts: number;
  ptsLabel: string;
  note?: string;
  steps?: { label: string; pts: number }[];
}
const SPEC = JSON.parse(readFileSync(resolve(__here, "../../hardware-design/awards-spec.json"), "utf8")) as { awards: SpecAward[] };
/** awards-spec.json has no shelf for five awards; the mockups place them here until the spec says otherwise. */
const SHELF_GAPS: Record<string, string> = { "back-to-back": "Crowns", "waiver-steal": "Gameballs", benchwarmer: "Gameballs", "tinker-stinker": "Scars", "goose-egg": "Scars" };
const spec = (id: string) => {
  const a = SPEC.awards.find((x) => x.id === id)!;
  return { ...a, shelf: a.shelf ?? SHELF_GAPS[id] ?? "Other" };
};
const awardArt = (id: string) => AWARDS.find((a) => a.id === id)!;
const tierRank = (t: TierKey) => TIER_ORDER.indexOf(t);
const prestige = (id: string) => tierRank(awardArt(id).tier) * 1000 - Math.abs(spec(id).pts);
const signed = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

// ---------------------------------------------------------------------------------------------------------------
// Shared page pieces
// ---------------------------------------------------------------------------------------------------------------

const KIND_LABEL: Record<Game["kind"], string> = {
  reg: "Regular season",
  qf: "Quarterfinal",
  sf: "Semifinal",
  final: "Championship",
  third: "Third place",
  cons1: "Consolation",
  sacko: "Sacko game",
};

function matchup(g: Game, o: { label?: string } = {}) {
  const live = !g.final;
  const side = (id: string, sc: number, top: Game["topHome"], inc: boolean) => {
    const res = live ? "" : winnerOf(g) === id ? "won" : loserOf(g) === id ? "lost" : "";
    const topLine = inc
      ? `<div class="top"><span class="inc">Lineup incomplete · player points not shown</span></div>`
      : `<div class="top">Top: ${top.pos} ${esc(top.player)} · <span class="mono">${f1(top.pts)}</span></div>`;
    return `<div class="side ${res}"><div style="min-width:0">${who(id, { sub: own(id).name })}${topLine}</div><div class="sc">${f1(sc)}${res === "won" ? '<span class="sr"> (won)</span>' : ""}</div></div>`;
  };
  const margin = Math.abs(g.hs - g.as);
  return `<article class="mu">${side(g.home, g.hs, g.topHome, g.incomplete === "home")}${side(g.away, g.as, g.topAway, g.incomplete === "away")}
<div class="foot"><span>${o.label ?? KIND_LABEL[g.kind]}</span>${live ? '<span class="tag live">Live</span>' : `<span class="mono" style="text-transform:none;letter-spacing:0">by ${f1(margin)}</span>`}</div></article>`;
}

function standingsTable(s: Season, o: { compact?: boolean; showFinish?: boolean } = {}) {
  const rows = s.table
    .map((r) => {
      const fin = s.complete ? finishOf(s, r.id) : 0;
      return `<tr${r.seed === SETTINGS.playoffTeams ? ' class="cut"' : ""}><td class="rk" data-v="${r.seed}">${r.seed}</td><td data-v="${esc(own(r.id).team)}">${who(r.id)}</td>
<td class="num" data-v="${r.w + r.t / 2}">${r.w}-${r.l}${r.t ? `-${r.t}` : ""}</td><td class="num" data-v="${r.pf}">${f1(r.pf)}</td>${o.compact ? "" : `<td class="num" data-v="${r.pa}">${f1(r.pa)}</td><td class="num ${r.streak.startsWith("W") ? "w" : r.streak.startsWith("L") ? "l" : ""}" data-v="${r.streak.startsWith("W") ? +r.streak.slice(1) : -r.streak.slice(1)}">${r.streak}</td>`}${o.showFinish ? `<td data-v="${fin}">${fin === 1 ? '<span class="tag gold">Champion</span>' : fin === s.owners.length ? '<span class="tag bad">Sacko</span>' : ordinal(fin)}</td>` : ""}</tr>`;
    })
    .join("");
  return `<div class="tbl" style="--tmin:${o.compact ? 340 : 600}px"><table class="sortable"><caption class="sr">Standings${s.complete ? "" : ` through week ${s.weeksFinal}`}</caption><thead><tr>
${th("#", { sort: "num", first: "asc", aria: "ascending" })}${th("Team", { sort: "text" })}${th("W-L", { num: true, sort: "num" })}${th("PF", { num: true, sort: "num" })}${o.compact ? "" : th("PA", { num: true, sort: "num" }) + th("Streak", { num: true, sort: "num" })}${o.showFinish ? th("Finish", { sort: "num", first: "asc" }) : ""}
</tr></thead><tbody>${rows}</tbody></table></div><p class="tnote">Top ${SETTINGS.playoffTeams} make the playoffs (dashed line) · seeds 1 and ${SETTINGS.byes} get a bye · ${SETTINGS.regWeeks}-week regular season (from the league's ESPN settings). Ties count as half a win.</p>`;
}

function seasonTiles(s: Season) {
  const reg = s.games.filter((g) => g.kind === "reg");
  let hi = { id: "", pts: 0, w: 0 };
  for (const g of reg) {
    if (g.hs > hi.pts) hi = { id: g.home, pts: g.hs, w: g.week };
    if (g.as > hi.pts) hi = { id: g.away, pts: g.as, w: g.week };
  }
  const pfTop = [...s.table].sort((a, b) => b.pf - a.pf)[0]!;
  return `<div class="tiles">
${tile("Champion", own(s.champion!).team, own(s.champion!).name, "hi txt")}
${tile("Runner-up", own(s.runnerUp!).team, own(s.runnerUp!).name, "txt")}
${tile("#1 seed", own(s.table[0]!.id).team, `${s.table[0]!.w}-${s.table[0]!.l} regular season`, "txt")}
${tile("Points title", f1(pfTop.pf), own(pfTop.id).team, "m")}
${tile("High game", f1(hi.pts), `${own(hi.id).team} · week ${hi.w}`, "m")}
${tile("Sacko", own(s.sacko!).team, own(s.sacko!).name, "txt")}
</div>`;
}

function bracket(s: Season) {
  const g = (k: Game["kind"]) => s.games.filter((x) => x.kind === k);
  const seedOf = (id: string) => s.table.find((r) => r.id === id)!.seed;
  const box = (x: Game, final = false) => {
    const line = (id: string, sc: number) =>
      `<div class="${loserOf(x) === id ? "lost" : ""}"><em>${seedOf(id)}</em><span>${esc(own(id).team)}</span><span class="s">${f1(sc)}</span></div>`;
    return `<div class="bk${final ? " final" : ""}">${line(x.home, x.hs)}${line(x.away, x.as)}</div>`;
  };
  const bye = (seed: number) => `<div class="bk"><div><em>${seed}</em><span>${esc(own(s.table[seed - 1]!.id).team)}</span><span class="s"></span></div><div><em></em><span class="bye">Bye in week 15</span><span></span></div></div>`;
  return `<div class="bracket" role="region" aria-label="Playoff bracket" tabindex="0"><div class="rounds">
<div><h4>Week 15 · Quarterfinals</h4><div class="col">${bye(1)}${g("qf").map((x) => box(x)).join("")}${bye(2)}</div></div>
<div><h4>Week 16 · Semifinals</h4><div class="col">${g("sf").map((x) => box(x)).join("")}</div></div>
<div><h4>Week 17 · Final &amp; third place</h4><div class="col">${box(g("final")[0]!, true)}<div><h4 style="margin-top:6px">Third place</h4>${box(g("third")[0]!)}</div></div></div>
</div></div>
<div class="sec-head" style="margin-top:28px"><h2 style="font-size:20px">Consolation · the Sacko</h2></div>
<div class="bracket"><div class="rounds" style="grid-template-columns:repeat(2,minmax(230px,1fr));min-width:480px">
<div><h4>Week 15</h4><div class="col">${g("cons1").map((x) => box(x)).join("")}</div></div>
<div><h4>Week 16 · loser takes the Sacko</h4><div class="col">${box(g("sacko")[0]!)}</div></div></div></div>`;
}

/** An owner's cabinet: one mark per award held, with a count and the seasons. */
function cabinet(owner: string, o: { width?: number; year?: number } = {}) {
  const mine = GRANTS.filter((g) => g.owner === owner && (o.year === undefined || g.year === o.year));
  const byAward = new Map<string, Grant[]>();
  for (const g of mine) byAward.set(g.awardId, [...(byAward.get(g.awardId) ?? []), g]);
  const shelves = new Map<string, string[]>();
  for (const id of [...byAward.keys()].sort((a, b) => prestige(a) - prestige(b))) {
    const sh = spec(id).shelf;
    shelves.set(sh, [...(shelves.get(sh) ?? []), id]);
  }
  return [...shelves.entries()]
    .map(([sh, ids]) => {
      const items = ids
        .map((id) => {
          const gs = byAward.get(id)!;
          const a = awardArt(id);
          if (a.steps) {
            const top = (["gold", "silver", "bronze"] as const).find((st) => gs.some((g) => g.step === st))!;
            return mark({ id, step: top, width: o.width ?? 110, sub: gs.find((g) => g.step === top)!.note, state: stateOf(id) });
          }
          const years = [...new Set(gs.map((g) => g.year))];
          const sub = gs.length > 4 ? `${gs.length} times, ${years[0]}–${years.at(-1)}` : gs.map((g) => (g.week ? `${g.year} wk ${g.week}` : g.year)).join(", ");
          return mark({ id, width: o.width ?? 110, count: gs.length, sub, state: stateOf(id), animate: tierRank(a.tier) < 3 });
        })
        .join("");
      return `<div class="sec-head" style="margin-top:24px;border-bottom-width:1px;border-color:var(--line-2)"><h3 style="font-size:19px;color:var(--muted)">${esc(sh)}</h3></div><div class="shelf" style="--w:${o.width ?? 110}px">${items}</div>`;
    })
    .join("");
}

function spark(values: number[], w = 96, h = 26) {
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - v * (h - 6)).toFixed(1)}`).join(" ");
  const last = pts.split(" ").at(-1)!.split(",");
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${h - 3}" y2="${h - 3}" stroke="${COLORS.line}"/><polyline points="${pts}" fill="none" stroke="${COLORS.gold}" stroke-width="2" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${COLORS.gold}"/></svg>`;
}

const storyCard = (a: (typeof ARTICLES)[number], big = false) =>
  `<article class="story panel" data-k="${a.beat}"><div class="kicker">${beatLabel(a.beat)} · Week ${a.week}</div><h3${big ? ' style="font-size:30px"' : ""}><a href="../article/article.html" style="text-decoration:none">${esc(a.headline)}</a></h3><p>${esc(a.deck)}</p><div class="byline">The Desk · ${a.date} · <span class="tag ok">Fact-checked</span></div></article>`;

// ---------------------------------------------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------------------------------------------

export function home() {
  const s = season(CURRENT);
  const live = s.games.filter((g) => g.kind === "reg" && g.week === LIVE_WEEK);
  const last = s.games.filter((g) => g.kind === "reg" && g.week === LIVE_WEEK - 1);
  let hi = { id: "", pts: 0 };
  for (const g of last) {
    if (g.hs > hi.pts) hi = { id: g.home, pts: g.hs };
    if (g.as > hi.pts) hi = { id: g.away, pts: g.as };
  }
  const odds = playoffOdds(LIVE_WEEK - 1);
  const recent = GRANTS.filter((g) => g.year === CURRENT && g.week === LIVE_WEEK - 1).sort((a, b) => prestige(a.awardId) - prestige(b.awardId));
  const leader = s.table[0]!;
  const body = `
${pageHead({
  kicker: `League of Champs!! · Monday, Nov 30, 2026 · ${CURRENT} season`,
  title: `Week ${LIVE_WEEK}`,
  lede: `Week ${LIVE_WEEK} is being played. Scores update every few minutes until Monday night's game ends. Standings and playoff chances below are through week ${LIVE_WEEK - 1}.`,
})}
${sampleNote("Fictional owners and teams (Owner A, Team Alpha) with simulated scores. The real page fills from imported, verified ESPN seasons.")}
<section class="sec" aria-labelledby="glance">
${secHead("At a glance", undefined, undefined, "glance")}
<div class="tiles">
${tile("Leader", own(leader.id).team, `${leader.w}-${leader.l} · ${f1(leader.pf)} pts`, "hi txt")}
${tile(`Week ${LIVE_WEEK - 1} high`, f1(hi.pts), own(hi.id).team, "m")}
${tile("Playoff spots", String(SETTINGS.playoffTeams), `${REG_WEEKS - LIVE_WEEK + 1} weeks left, this one included`)}
${tile("Next article", "Weekly Recap", "Tue Dec 1 · 9:00 AM", "txt")}
</div></section>
<section class="sec" aria-labelledby="tw">
${secHead(`This week · week ${LIVE_WEEK}`, { href: "../season/season.html", label: "All scores" }, undefined, "tw")}
<div class="grid" style="--min:320px">${live.map((g) => matchup(g, { label: `Week ${LIVE_WEEK}` })).join("")}</div>
</section>
<div class="cols c2">
<section class="sec" aria-labelledby="st">${secHead("Standings", { href: "../season/season.html", label: "Full table" }, `Through week ${LIVE_WEEK - 1}.`, "st")}
${standingsTable(s, { compact: true })}</section>
<section class="sec" aria-labelledby="pc">${secHead("Playoff chances", { href: "../playoff-chances/playoff-chances.html", label: "Every team" }, `After week ${LIVE_WEEK - 1}. Shown from week 8.`, "pc")}
<div class="panel" style="display:grid;gap:10px">${odds
    .slice(0, 8)
    .map((o) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;gap:10px;align-items:center">${who(o.id)}<div class="bar"><i style="width:${(o.playoffs * 100).toFixed(1)}%"></i></div><span class="num" style="text-align:right">${pct(o.playoffs)}%</span></div>`)
    .join("")}</div></section>
</div>
<section class="sec" aria-labelledby="la">${secHead("Latest articles", { href: "../articles/articles.html", label: "All articles" }, undefined, "la")}
<div class="cols c21"><div>${storyCard(ARTICLES[0]!, true)}</div><div style="display:grid;gap:12px">${ARTICLES.slice(1, 4).map((a) => storyCard(a)).join("")}</div></div></section>
<section class="sec" aria-labelledby="hw">${secHead(`New hardware · week ${LIVE_WEEK - 1}`, { href: "../hardware/hardware.html", label: "The catalog" }, "Awarded after each week's scores are verified. Trophies are permanent.", "hw")}
<div class="shelf" style="--w:120px">${recent.map((g) => mark({ id: g.awardId, width: 120, sub: `${own(g.owner).team} · ${esc(g.note)}`, state: stateOf(g.awardId) })).join("")}</div></section>`;
  return page({ title: "Home", nav: "home", route: "/", body, art: true, pts: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Seasons list and one season
// ---------------------------------------------------------------------------------------------------------------

export function seasons() {
  const cards = [...SEASONS]
    .reverse()
    .map((s) => {
      const status = !s.complete
        ? `<span class="tag live">In progress</span> <span class="tag">Week ${LIVE_WEEK}</span>`
        : `<span class="tag ok">Verified</span>${s.year <= 2016 ? ' <span class="tag warn">Some lineups incomplete</span>' : ""}`;
      const inner = s.complete
        ? `<div style="display:grid;gap:10px;margin-top:12px">${who(s.champion!, { href: false, sub: `Champion · ${own(s.champion!).name}` })}
<dl style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0;font-size:14px"><dt class="muted">Runner-up</dt><dd style="margin:0">${esc(own(s.runnerUp!).team)}</dd><dt class="muted">#1 seed</dt><dd style="margin:0">${esc(own(s.table[0]!.id).team)} (${s.table[0]!.w}-${s.table[0]!.l})</dd><dt class="muted">Sacko</dt><dd style="margin:0">${esc(own(s.sacko!).team)}</dd></dl></div>`
        : `<div style="display:grid;gap:10px;margin-top:12px">${who(s.table[0]!.id, { href: false, sub: `Leads at ${s.table[0]!.w}-${s.table[0]!.l}` })}<p class="muted" style="font-size:14px">${REG_WEEKS - LIVE_WEEK + 1} regular-season weeks left, including this one.</p></div>`;
      return `<a class="panel card edge" style="--tc:${s.complete ? COLORS.gold : COLORS.win}" href="../season/season.html"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h3 style="font-size:40px;font-weight:800">${s.year}</h3><div class="tags">${status}</div></div>${inner}</a>`;
    })
    .join("");
  const titles = new Map<string, number>();
  for (const s of SEASONS) if (s.champion) titles.set(s.champion, (titles.get(s.champion) ?? 0) + 1);
  const body = `
${pageHead({ kicker: `${CURRENT - FIRST + 1} seasons · ${FIRST} to ${CURRENT}`, title: "Seasons", lede: "Every season since the league began. A season appears here only after its scores add up to ESPN's own totals." })}
${sampleNote("Champions, records and teams here are simulated. The real page lists the league's verified seasons.")}
<section class="sec" aria-labelledby="mt">${secHead("Most titles", undefined, undefined, "mt")}
<div class="tiles">${[...titles.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id, n]) => tile(own(id).team, String(n), `${n === 1 ? "title" : "titles"} · ${own(id).name}`))
    .join("")}</div></section>
<section class="sec" aria-labelledby="all">${secHead("Every season", undefined, "2013 to 2016: ESPN's history is missing some starting lineups. Scores and records are complete; player points for those sides are not shown.", "all")}
<div class="grid" style="--min:300px">${cards}</div></section>`;
  return page({ title: "Seasons", nav: "seasons", route: "/seasons", body });
}

export function seasonPage() {
  const y = 2015;
  const s = season(y);
  const weeks = [...new Set(s.games.map((g) => g.week))];
  const weekLabel = (w: number) => (w <= REG_WEEKS ? `Week ${w}` : w === 15 ? "Week 15 · Quarterfinals" : w === 16 ? "Week 16 · Semifinals" : "Week 17 · Final");
  const incWeeks = new Set(s.games.filter((g) => g.incomplete).map((g) => g.week));
  const firstInc = [...incWeeks][0] ?? 1;
  const panels = weeks
    .map(
      (w) =>
        `<div data-key="${w}" class="wkpanel"${w === firstInc ? "" : " hidden"}><div class="grid" style="--min:320px">${s.games
          .filter((g) => g.week === w)
          .map((g) => matchup(g, { label: `${weekLabel(w).split(" · ")[0]} · ${KIND_LABEL[g.kind]}` }))
          .join("")}</div></div>`,
    )
    .join("");
  const yearGrants = GRANTS.filter((g) => g.year === y && !g.week).sort((a, b) => prestige(a.awardId) - prestige(b.awardId));
  const weekly = new Map<string, number>();
  for (const g of GRANTS.filter((x) => x.year === y && x.week)) weekly.set(`${g.awardId}|${g.owner}`, (weekly.get(`${g.awardId}|${g.owner}`) ?? 0) + 1);
  const body = `
${pageHead({
  crumbs: `<a href="../seasons/seasons.html">Seasons</a> / ${y}`,
  kicker: `Season ${y} · ${s.owners.length} teams · ${REG_WEEKS}-week regular season`,
  title: `The ${y} season`,
  extra: `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;align-items:center"><a class="btn sm" href="#" aria-label="Previous season, ${y - 1}">← ${y - 1}</a>
<label class="sr" for="yr">Season</label><select id="yr" style="width:auto">${[...SEASONS].reverse().map((x) => `<option${x.year === y ? " selected" : ""}>${x.year}</option>`).join("")}</select>
<a class="btn sm" href="#" aria-label="Next season, ${y + 1}">${y + 1} →</a><span class="tag ok">Verified · matches ESPN</span><span class="tag warn">${incWeeks.size} weeks have an incomplete lineup</span></div>`,
})}
${sampleNote(`A simulated ${y}. It shows how a season from 2013 to 2016 looks when ESPN's history is missing some starting lineups.`)}
<section class="sec" aria-label="Season summary">${seasonTiles(s)}</section>
<div class="toolbar"><div class="seg" role="tablist" aria-label="Season sections">
<button type="button" role="tab" id="t-st" aria-controls="p-st" aria-selected="true">Standings</button>
<button type="button" role="tab" id="t-rs" aria-controls="p-rs" aria-selected="false" tabindex="-1">Results</button>
<button type="button" role="tab" id="t-po" aria-controls="p-po" aria-selected="false" tabindex="-1">Playoffs</button>
<button type="button" role="tab" id="t-aw" aria-controls="p-aw" aria-selected="false" tabindex="-1">Awards</button></div></div>
<section id="p-st" role="tabpanel" aria-labelledby="t-st" class="sec" style="margin-top:20px">${standingsTable(s, { showFinish: true })}</section>
<section id="p-rs" role="tabpanel" aria-labelledby="t-rs" class="sec" style="margin-top:20px" hidden>
<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px"><button class="btn sm" type="button" data-step-for="wk" data-step="-1" aria-label="Previous week">←</button>
<label class="sr" for="wk">Week</label><select id="wk" data-show=".wkpanel" style="width:auto;min-width:220px">${weeks.map((w) => `<option value="${w}"${w === firstInc ? " selected" : ""}>${weekLabel(w)}</option>`).join("")}</select>
<button class="btn sm" type="button" data-step-for="wk" data-step="1" aria-label="Next week">→</button></div>
${panels}
<ul class="rules" style="margin-top:18px"><li><span><b>Lineup incomplete.</b> ESPN's history left this side's starting lineup short for the week. The score and result are ESPN's own and count everywhere; player points for that side are not shown or added to any player total.</span></li></ul>
</section>
<section id="p-po" role="tabpanel" aria-labelledby="t-po" class="sec" style="margin-top:20px" hidden>${bracket(s)}</section>
<section id="p-aw" role="tabpanel" aria-labelledby="t-aw" class="sec" style="margin-top:20px" hidden>
${secHead("Season awards")}
<div class="shelf" style="--w:120px">${yearGrants.map((g) => mark({ id: g.awardId, width: 120, step: g.step, sub: `${esc(own(g.owner).team)} · ${esc(g.note)}`, state: stateOf(g.awardId) })).join("")}</div>
${secHead("Weekly awards")}
<div class="shelf" style="--w:96px">${[...weekly.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([k, n]) => {
      const [id, o] = k.split("|") as [string, string];
      return mark({ id, width: 96, count: n, sub: esc(own(o).team), state: stateOf(id), animate: false });
    })
    .join("")}</div></section>`;
  return page({ title: `${y} season`, nav: "seasons", route: "/seasons/[year]", body, art: true, pts: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Owners and one owner
// ---------------------------------------------------------------------------------------------------------------

function topMarks(owner: string, n: number) {
  const ids = [...new Set(GRANTS.filter((g) => g.owner === owner && grantPts(g) > 0).map((g) => g.awardId))].sort((a, b) => prestige(a) - prestige(b)).slice(0, n);
  return ids.map((id) => mark({ id, width: 64, animate: false, state: stateOf(id) })).join("");
}

export function owners() {
  const active = OWNERS.filter((o) => o.to === null);
  const former = OWNERS.filter((o) => o.to !== null);
  const card = (id: string) => {
    const c = career(id);
    const o = own(id);
    return `<article class="panel card edge" style="--tc:${o.color};display:grid;gap:12px">${who(id, { sub: `${o.name} · since ${o.from}${o.to ? `, left after ${o.to}` : ""}`, size: 44 })}
<dl style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0;text-align:center">
<div><dt class="lbl" style="font:600 12px var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)">Record</dt><dd class="mono" style="margin:2px 0 0">${c.w}-${c.l}${c.t ? `-${c.t}` : ""}</dd></div>
<div><dt style="font:600 12px var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)">Titles</dt><dd class="mono" style="margin:2px 0 0">${c.titles}</dd></div>
<div><dt style="font:600 12px var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)">Finals</dt><dd class="mono" style="margin:2px 0 0">${c.finals}</dd></div>
<div><dt style="font:600 12px var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)">Playoffs</dt><dd class="mono" style="margin:2px 0 0">${c.playoffs}</dd></div></dl>
<div class="shelf" style="--w:64px;justify-items:start;grid-template-columns:repeat(3,64px);gap:10px">${topMarks(id, 3)}</div>
<a class="btn sm" href="../owner/owner.html">Career, head-to-head &amp; cabinet →</a></article>`;
  };
  const rows = OWNERS.map((o) => {
    const c = career(o.id);
    const wp = (c.w + c.t / 2) / Math.max(1, c.w + c.l + c.t);
    return `<tr><td data-v="${esc(o.team)}">${who(o.id)}</td><td class="num">${c.seasons}</td><td class="num" data-v="${c.w}">${c.w}-${c.l}${c.t ? `-${c.t}` : ""}</td><td class="num" data-v="${wp}">${wp.toFixed(3).replace(/^0/, "")}</td>
<td class="num" data-v="${c.pf}">${f1(c.pf)}</td><td class="num">${c.titles}</td><td class="num">${c.finals}</td><td class="num">${c.playoffs}</td><td class="num">${c.sackos}</td><td class="num gated" data-v="${hardwareScore(o.id)}">${hardwareScore(o.id)}</td></tr>`;
  }).join("");
  const body = `
${pageHead({ kicker: `${active.length} owners now · ${OWNERS.length} since ${FIRST}`, title: "Owners", lede: "Records follow the person, not the team name. Regular-season record and points; playoffs counted separately." })}
${sampleNote("Owner A to Owner K and their teams are fictional, with simulated careers.")}
<section class="sec" aria-labelledby="now">${secHead(`${CURRENT} owners`, undefined, undefined, "now")}<div class="grid" style="--min:300px">${active.map((o) => card(o.id)).join("")}</div></section>
<section class="sec" aria-labelledby="fm">${secHead("Former owners", undefined, "Their games still count in every head-to-head record.", "fm")}<div class="grid" style="--min:300px">${former.map((o) => card(o.id)).join("")}</div></section>
<section class="sec" aria-labelledby="tb">${secHead("All-time table", undefined, "Tap a column to sort.", "tb")}
<div class="tbl" style="--tmin:820px"><table class="sortable"><caption class="sr">All-time owner records</caption><thead><tr>${th("Owner", { sort: "text" })}${th("Seasons", { num: true, sort: "num" })}${th("W-L", { num: true, sort: "num", aria: "descending" })}${th("Win %", { num: true, sort: "num" })}${th("PF", { num: true, sort: "num" })}${th("Titles", { num: true, sort: "num" })}${th("Finals", { num: true, sort: "num" })}${th("Playoffs", { num: true, sort: "num" })}${th("Sackos", { num: true, sort: "num" })}${th("Hardware Score", { num: true, sort: "num", cls: "gated" })}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
  return page({ title: "Owners", nav: "owners", route: "/owners", body, art: true, pts: true });
}

export function ownerPage() {
  const id = "a";
  const o = own(id);
  const c = career(id);
  const h2h = headToHead(id);
  const wp = (c.w + c.t / 2) / (c.w + c.l + c.t);
  const seasonRows = SEASONS.filter((s) => s.owners.includes(id))
    .reverse()
    .map((s) => {
      const r = s.table.find((x) => x.id === id)!;
      const inc = s.games.filter((g) => (g.home === id && g.incomplete === "home") || (g.away === id && g.incomplete === "away")).length;
      const fin = finishOf(s, id);
      return `<tr><td class="num" data-v="${s.year}"><a href="../season/season.html">${s.year}</a></td><td>${esc(o.team)}</td><td class="num" data-v="${r.w}">${r.w}-${r.l}${r.t ? `-${r.t}` : ""}</td><td class="num" data-v="${r.pf}">${f1(r.pf)}</td><td class="num" data-v="${r.seed}">${r.seed}</td>
<td data-v="${s.complete ? fin : 0}">${!s.complete ? '<span class="tag live">In progress</span>' : fin === 1 ? '<span class="tag gold">Champion</span>' : fin === s.owners.length ? '<span class="tag bad">Sacko</span>' : ordinal(fin)}</td>
<td>${inc ? `<span class="inc">${inc} ${inc === 1 ? "week" : "weeks"} incomplete</span>` : '<span class="muted">Complete</span>'}</td></tr>`;
    })
    .join("");
  const h2hRows = h2h
    .map((h) => {
      const last = h.last!;
      const meFirst = last.home === id;
      const won = winnerOf(last) === id;
      return `<tr><td data-v="${esc(own(h.opp).team)}">${who(h.opp, { sub: `${own(h.opp).name}${own(h.opp).to ? " · former" : ""}` })}</td><td class="num" data-v="${h.w - h.l}"><b class="${h.w > h.l ? "w" : h.w < h.l ? "l" : ""}">${h.w}-${h.l}${h.t ? `-${h.t}` : ""}</b></td>
<td class="num" data-v="${h.pf - h.pa}">${f1(h.pf)} – ${f1(h.pa)}</td><td>${h.playoffs ? h.playoffs.split("").map((x) => `<span class="tag ${x === "W" ? "ok" : "bad"}">${x}</span>`).join(" ") : '<span class="muted">—</span>'}</td>
<td class="mono" style="font-size:13px;white-space:nowrap">${last.year} wk ${last.week} · <span class="${won ? "w" : "l"}">${won ? "W" : "L"}</span> ${f1(meFirst ? last.hs : last.as)}–${f1(meFirst ? last.as : last.hs)}</td></tr>`;
    })
    .join("");
  const notEarned = ["dynasty", "perfect-season", "cinderella", "wire-to-wire", "lazarus", "iron-man"].filter((x) => !GRANTS.some((g) => g.owner === id && g.awardId === x));
  const recent = season(CURRENT).games.filter((g) => (g.home === id || g.away === id) && g.week >= LIVE_WEEK - 3 && g.week <= LIVE_WEEK).sort((a, b) => b.week - a.week);
  const body = `
${pageHead({
  crumbs: `<a href="../owners/owners.html">Owners</a> / ${esc(o.name)}`,
  kicker: `Owner since ${o.from} · ${c.seasons} seasons`,
  title: `<span style="display:flex;align-items:center;gap:16px">${chip(id, 64)}<span>${esc(o.name)}</span></span>`,
  lede: `Plays as <b style="color:var(--paper)">${esc(o.team)}</b>. Team names: ${esc(o.team)} (${o.from} to now).`,
})}
${sampleNote("Owner A is fictional. Career numbers, head-to-head records and the trophy cabinet are simulated.")}
<section class="sec" aria-label="Career">
<div class="tiles">
${tile("Regular season", `${c.w}-${c.l}${c.t ? `-${c.t}` : ""}`, `${wp.toFixed(3).replace(/^0/, "")} win %`, "hi")}
${tile("Titles", String(c.titles), `${c.finals} finals · best ${c.best}`)}
${tile("Playoffs", String(c.playoffs), `of ${c.seasons - 1} finished seasons`)}
${tile("Points for", f1(c.pf), `${f1(c.pf / Math.max(1, c.w + c.l + c.t))} a game`, "m")}
${tile("Trophies", String(trophyCount(id)), "awards held, all seasons")}
<div class="tile gated">${'<div class="lbl">Hardware Score</div>'}<div class="val">${hardwareScore(id)}</div><div class="sub">Shown because the admin turned points on</div></div>
</div></section>
<section class="sec" aria-labelledby="cab">${secHead("Trophy cabinet", { href: "../hardware/hardware.html", label: "How each is won" }, "Every award follows the owner. Earned trophies are permanent; a disabled award shows as paused, an archived one as retired.", "cab")}
${cabinet(id)}
<details style="margin-top:22px"><summary class="btn sm" style="list-style:none;width:max-content">Show awards not yet earned (${notEarned.length})</summary>
<div class="shelf" style="--w:96px;margin-top:16px">${notEarned.map((x) => mark({ id: x, width: 96, state: "locked" })).join("")}</div></details></section>
<section class="sec" aria-labelledby="rg">${secHead("Recent games", undefined, undefined, "rg")}<div class="grid" style="--min:320px">${recent.map((g) => matchup(g, { label: `${g.year} · Week ${g.week}` })).join("")}</div></section>
<section class="sec" aria-labelledby="sb">${secHead("Season by season", undefined, "Lineup column: 2013 to 2016 weeks where ESPN's history is missing part of this team's starting lineup.", "sb")}
<div class="tbl long" style="--tmin:640px"><table class="sortable"><caption class="sr">Season by season</caption><thead><tr>${th("Season", { num: true, sort: "num", aria: "descending" })}${th("Team")}${th("W-L", { num: true, sort: "num" })}${th("PF", { num: true, sort: "num" })}${th("Seed", { num: true, sort: "num", first: "asc" })}${th("Finish", { sort: "num", first: "asc" })}${th("Lineups")}</tr></thead><tbody>${seasonRows}</tbody></table></div></section>
<section class="sec" aria-labelledby="hh">${secHead("Head-to-head", undefined, "All games, regular season and playoffs. Former owners included.", "hh")}
<div class="tbl" style="--tmin:720px"><table class="sortable"><caption class="sr">Head-to-head</caption><thead><tr>${th("Opponent", { sort: "text" })}${th("W-L", { num: true, sort: "num", aria: "descending" })}${th("Points", { num: true, sort: "num" })}${th("Playoff meetings")}${th("Last meeting")}</tr></thead><tbody>${h2hRows}</tbody></table></div></section>`;
  return page({ title: o.name, nav: "owners", route: "/owners/[id]", body, art: true, pts: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Hardware: catalog + Player Rankings
// ---------------------------------------------------------------------------------------------------------------

export function hardware() {
  const holders = (id: string) => new Set(GRANTS.filter((g) => g.awardId === id).map((g) => g.owner)).size;
  const cards = [...SPEC.awards]
    .sort((x, y) => tierRank(x.tier) - tierRank(y.tier) || y.pts - x.pts || x.name.localeCompare(y.name))
    .map((a) => {
      const art = awardArt(a.id);
      const st = AWARD_STATUS[a.id];
      const steps = art.steps
        ? `<div style="display:flex;gap:10px;margin-top:10px">${art.steps
            .map((s) => `<div style="display:grid;justify-items:center;gap:2px">${mark({ id: a.id, step: s.step, width: 40, caption: false, animate: false })}<span style="font:600 11px/1.1 var(--display);text-transform:uppercase;color:var(--muted)">${esc(s.label)}</span><span class="pts gated mono" style="font-size:11px">${s.pts}</span></div>`)
            .join("")}</div>`
        : "";
      const n = holders(a.id);
      return `<article class="panel edge tc-${a.tier}" data-rank="${tierRank(a.tier)}" data-pts="${a.pts}" data-name="${esc(a.name)}" style="display:grid;grid-template-columns:84px minmax(0,1fr);gap:12px;align-items:start">
${mark({ id: a.id, width: 84, caption: false, animate: tierRank(a.tier) < 2, state: st === "disabled" ? "paused" : st === "archived" ? "retired" : "earned" })}
<div style="min-width:0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h3 style="font-size:21px;line-height:1.05">${esc(a.name)}</h3><span class="mono gated${a.pts < 0 ? " l" : ""}" style="font-size:13px;white-space:nowrap">${esc(a.ptsLabel.replace(/-/g, "−"))}</span></div>
<div style="font:600 12.5px/1.2 var(--display);text-transform:uppercase;letter-spacing:.07em;color:var(--muted);margin-top:4px">${esc(a.cadence)}</div>
<p style="margin-top:6px;font-size:15px">${esc(a.desc)}</p>${steps}
<div class="tags" style="margin-top:8px">${st === "disabled" ? '<span class="tag">Paused</span>' : st === "archived" ? '<span class="tag">Retired</span>' : ""}<span class="tag">${n ? `${n} ${n === 1 ? "owner holds" : "owners hold"} it` : "Not won yet"}</span><span class="tierlbl" style="color:${TIER_COLOR[a.tier]}">${TIER_LABEL[a.tier]}</span></div></div></article>`;
    })
    .join("");
  const rankRows = (year?: number) => {
    const rows = OWNERS.filter((o) => (year ? o.to === null || o.to >= year : true))
      .map((o) => ({ id: o.id, score: hardwareScore(o.id, year), n: trophyCount(o.id, year) }))
      .filter((r) => r.n || year === undefined)
      .sort((a, b) => b.score - a.score);
    const max = Math.max(1, ...rows.map((r) => r.score));
    return rows
      .map((r, i) => {
        const sig = GRANTS.filter((g) => g.owner === r.id && (year === undefined || g.year === year) && grantPts(g) > 0).sort((a, b) => prestige(a.awardId) - prestige(b.awardId))[0];
        return `<tr><td class="rk" data-v="${i + 1}">${i + 1}</td><td data-v="${esc(own(r.id).team)}">${who(r.id)}</td><td class="num gated" data-v="${r.score}" style="min-width:150px">${r.score}<div class="bar heat" style="margin-top:5px"><i style="width:${Math.max(0, (r.score / max) * 100).toFixed(1)}%"></i></div></td><td class="num" data-v="${r.n}">${r.n}</td>
<td data-v="${sig ? prestige(sig.awardId) : 99999}">${sig ? `<div style="display:flex;align-items:center;gap:10px">${mark({ id: sig.awardId, step: sig.step, width: 40, caption: false, animate: false })}<span style="font-size:14px">${esc(awardArt(sig.awardId).name)}</span></div>` : "—"}</td></tr>`;
      })
      .join("");
  };
  const rankTable = (year?: number) =>
    `<div class="tbl" style="--tmin:620px"><table class="sortable"><caption class="sr">Player rankings${year ? `, ${year}` : ", all time"}</caption><thead><tr>${th("Rank", { sort: "num", first: "asc", aria: "ascending" })}${th("Owner", { sort: "text" })}${th("Hardware Score", { num: true, sort: "num", cls: "gated" })}${th("Trophies", { num: true, sort: "num" })}${th("Signature hardware", { sort: "num", first: "asc" })}</tr></thead><tbody>${rankRows(year)}</tbody></table></div>`;
  const legend = TIER_ORDER.map((t) => `<span style="display:inline-flex;align-items:center;gap:6px;color:${TIER_COLOR[t]};font:600 13px/1.2 var(--display);text-transform:uppercase;letter-spacing:.06em"><i style="width:10px;height:10px;background:${TIER_COLOR[t]};border-radius:2px"></i>${TIER_LABEL[t]}<em class="a-r" style="font:12px var(--serif);color:var(--muted);text-transform:none;font-style:normal">${ringStone(t)}</em></span>`).join("");
  const body = `
${pageHead({ kicker: `${SPEC.awards.length} awards · computed from verified ESPN data`, title: "Hardware", lede: "Every trophy, honour, gameball and penalty in the league. Each has one exact rule, rerun over the whole history after every import. Its tier sets the order and the colour on its left edge." })}
<div class="shelf" style="--w:72px;justify-items:start;grid-template-columns:repeat(auto-fill,72px);margin-top:20px" aria-hidden="true">${["dynasty", "the-champs-cup", "runner-up", "cinderella", "waiver-hawk", "the-sacko"].map((x) => mark({ id: x, width: 72, caption: false })).join("")}</div>
<div class="toolbar"><div class="seg" role="tablist" aria-label="Hardware view"><button type="button" role="tab" id="t-cat" aria-controls="p-cat" aria-selected="true">All hardware</button><button type="button" role="tab" id="t-rank" aria-controls="p-rank" aria-selected="false" tabindex="-1">Player Rankings</button></div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><label class="sr" for="catsort">Sort hardware</label><select id="catsort" style="width:auto"><option value="prestige">Prestige</option><option value="high">Highest points</option><option value="low">Lowest / penalties</option><option value="alpha">A to Z</option></select>
<button type="button" class="btn sm" id="reveal" aria-pressed="false">Show tiers</button></div></div>
<style>.tierlbl{display:none;font:700 11.5px/1 var(--display);text-transform:uppercase;letter-spacing:.1em;border:1px solid currentColor;border-radius:3px;padding:3px 6px 2px}body.reveal-on .tierlbl{display:inline-block}.legend{display:none;flex-wrap:wrap;gap:6px 14px;margin-top:14px}body.reveal-on .legend{display:flex}#reveal[aria-pressed=true]{border-color:var(--gold);color:var(--gold)}</style>
<div class="legend" aria-label="Tier key">${legend}</div>
<section id="p-cat" role="tabpanel" aria-labelledby="t-cat" style="margin-top:18px"><div class="grid" id="catgrid" style="--min:310px">${cards}</div>
<section class="sec" aria-labelledby="gr">${secHead("Ground rules", undefined, undefined, "gr")}<ul class="rules">
<li><span><b>Verified seasons only.</b> A season's awards appear only after its scores add up to ESPN's own totals. Lineup awards also need that season's lineups to add up to every game score.</span></li>
<li><span><b>Computed, never typed.</b> One rule per award, rerun over the whole history after each import.</span></li>
<li><span><b>Trophies follow the owner,</b> and they are permanent. A paused award keeps every trophy already won; so does a retired one.</span></li>
<li><span><b>Ties share.</b> Exact ties to the hundredth give the award to everyone tied.</span></li></ul></section></section>
<section id="p-rank" role="tabpanel" aria-labelledby="t-rank" style="margin-top:18px" hidden>
${sampleNote("Owners and counts are simulated to show the layout.")}
<div style="margin:16px 0 12px" class="seg" role="tablist" aria-label="Ranking period"><button type="button" role="tab" id="t-ts" aria-controls="p-ts" aria-selected="true">This season</button><button type="button" role="tab" id="t-at" aria-controls="p-at" aria-selected="false" tabindex="-1">All-time</button></div>
<div id="p-ts" role="tabpanel" aria-labelledby="t-ts"><p class="tnote" style="margin:0 0 10px">${CURRENT} through week ${LIVE_WEEK - 1}. Season awards are added when the season ends.</p>${rankTable(CURRENT)}</div>
<div id="p-at" role="tabpanel" aria-labelledby="t-at" hidden><p class="tnote" style="margin:0 0 10px">Every verified season since ${FIRST}, former owners included.</p>${rankTable()}</div>
<p class="tnote ungated">Ranked by Hardware Score: each award's points added up, penalties taken off. The league shows the scores when the admin turns them on. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.</p>
<p class="tnote gated">Hardware Score adds up the points of every award held; each milestone step adds its own points and Waiver Wire awards subtract. Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos.</p>
</section>`;
  return page({ title: "Hardware", nav: "hardware", route: "/hardware", body, art: true, pts: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Articles list and article
// ---------------------------------------------------------------------------------------------------------------

export function articles() {
  const groups = new Map<number, typeof ARTICLES>();
  for (const a of ARTICLES) {
    const cyc = a.beat === "recap" || a.beat === "power-rankings" ? a.week + 1 : a.week;
    groups.set(cyc, [...(groups.get(cyc) ?? []), a]);
  }
  const chips = [`<button type="button" data-f="all" aria-pressed="true">All</button>`, ...BEATS.map((b) => `<button type="button" data-f="${b.type}" aria-pressed="false">${b.label}</button>`)].join("");
  const body = `
${pageHead({ kicker: `The Desk · ${ARTICLES.length} articles this season`, title: "Articles", lede: "Recaps, rankings and previews, written by AI from the league's verified data. Every number and name is checked against the database before an article publishes; one that fails is held for an admin." })}
${sampleNote("Headlines are generated from the simulated season. The schedule is the league's real one.")}
<section class="sec" aria-labelledby="nx">${secHead("Publishing schedule", undefined, "Central time. A new article appears at each of these times.", "nx")}
<div class="tiles">${BEATS.map((b, i) => tile(b.label, `${b.day} ${b.time}`, i === 0 ? '<span class="tag gold">Next · Tue Dec 1</span>' : b.type === "playoff-picture" ? "From week 8" : "Every week", "m")).join("")}</div></section>
<section class="sec" aria-labelledby="ls">${secHead("All articles", undefined, undefined, "ls")}
<div class="chips" data-filter="alist" role="group" aria-label="Filter by type">${chips}</div>
<p class="tnote" style="margin:10px 0 0"><span data-count-for="alist">${ARTICLES.length}</span> shown</p>
<div id="alist">${[...groups.entries()]
    .map(([wk, list]) => `<div data-group style="margin-top:22px"><h3 style="font-size:18px;color:var(--muted);margin-bottom:10px">Week ${wk}</h3><div class="grid" style="--min:300px">${list.map((a) => storyCard(a)).join("")}</div></div>`)
    .join("")}</div></section>`;
  return page({ title: "Articles", nav: "articles", route: "/articles", body });
}

export function article() {
  const a = ARTICLES.find((x) => x.beat === "recap" && x.week === LIVE_WEEK - 1)!;
  const s = season(CURRENT);
  const games = s.games.filter((g) => g.kind === "reg" && g.week === a.week).sort((x, y) => Math.abs(y.hs - y.as) - Math.abs(x.hs - x.as));
  const g0 = games[0]!;
  const W = (g: Game) => own(winnerOf(g)!).team;
  const L = (g: Game) => own(loserOf(g)!).team;
  const ws = (g: Game) => f1(Math.max(g.hs, g.as));
  const ls = (g: Game) => f1(Math.min(g.hs, g.as));
  const close = [...games].sort((x, y) => Math.abs(x.hs - x.as) - Math.abs(y.hs - y.as))[0]!;
  const t = s.table;
  const checked = 6 + games.length * 2;
  const body = `
${pageHead({
  crumbs: `<a href="../articles/articles.html">Articles</a> / ${beatLabel(a.beat)}`,
  kicker: `${beatLabel(a.beat)} · Week ${a.week} · ${CURRENT}`,
  title: esc(a.headline),
  lede: esc(a.deck),
  extra: `<div class="byline" style="margin-top:14px">The Desk · written by AI from verified league data · published ${a.date}, 9:00 AM CT · <span class="tag ok">Fact-checked</span></div>`,
})}
${sampleNote("This article is generated from the simulated season. Its numbers match the sample data on the other mockups.")}
<div class="cols c21" style="margin-top:28px;align-items:start">
<article class="prose">
<p>${esc(W(g0))} put up ${ws(g0)} and beat ${esc(L(g0))} by ${f1(Math.abs(g0.hs - g0.as))}, the widest margin of week ${a.week}. ${esc(L(g0))} managed ${ls(g0)}.</p>
<blockquote>${f1(Math.abs(g0.hs - g0.as))} points. The week's biggest win.</blockquote>
<p>The closest game went to ${esc(W(close))}, ${ws(close)} to ${ls(close)} over ${esc(L(close))}, a margin of ${f1(Math.abs(close.hs - close.as))}.</p>
<h2>The table</h2>
<p>${esc(own(t[0]!.id).team)} leads at ${t[0]!.w}-${t[0]!.l}. ${esc(own(t[5]!.id).team)} holds the last playoff seat at ${t[5]!.w}-${t[5]!.l}, with ${esc(own(t[6]!.id).team)} one place back at ${t[6]!.w}-${t[6]!.l}.</p>
<h2>Every score</h2>
<div class="grid" style="--min:280px;font-size:16px">${games.map((g) => matchup(g, { label: `Week ${a.week}` })).join("")}</div>
</article>
<aside style="display:grid;gap:16px">
<div class="factbox"><h2 style="font-size:20px">Fact check · passed</h2><p style="font-size:14px;margin-top:6px">${checked} numbers and ${games.length * 2} team names in this article were checked against the database before it published. All match.</p>
<ul class="checks" style="margin-top:10px;font-size:14px"><li class="ok">Scores match ESPN's week ${a.week} totals</li><li class="ok">Standings match the table through week ${a.week}</li><li class="ok">Margins worked out from stored scores</li></ul></div>
<div class="panel"><h2 style="font-size:20px">More from week ${a.week}</h2><div style="display:grid;gap:10px;margin-top:10px">${ARTICLES.filter((x) => x !== a && x.week >= a.week)
    .slice(0, 3)
    .map((x) => `<a href="#" style="text-decoration:none;display:block"><div class="kicker" style="font-size:12px">${beatLabel(x.beat)}</div><b style="font:700 18px/1.1 var(--display);text-transform:uppercase">${esc(x.headline)}</b></a>`)
    .join("")}</div></div></aside></div>`;
  return page({ title: a.headline, nav: "articles", route: "/articles/[slug]", body });
}

// ---------------------------------------------------------------------------------------------------------------
// Playoff chances
// ---------------------------------------------------------------------------------------------------------------

export function playoffChances() {
  const s = season(CURRENT);
  const after = LIVE_WEEK - 1;
  const now = playoffOdds(after);
  const trend = new Map(s.owners.map((id) => [id, [] as number[]]));
  for (let w = 7; w <= after; w++) for (const o of playoffOdds(w)) trend.get(o.id)!.push(o.playoffs);
  const row = (o: (typeof now)[number]) => {
    const r = s.table.find((x) => x.id === o.id)!;
    const status = o.playoffs === 1 ? '<span class="tag ok">In every run</span>' : o.playoffs === 0 ? '<span class="tag bad">Out in every run</span>' : "";
    const cell = (x: number, cls = "") => `<td data-v="${x}" style="min-width:140px"><div class="pctcell"><span class="num" style="text-align:right">${pct(x)}%</span><div class="bar ${cls}"><i style="width:${(x * 100).toFixed(1)}%"></i></div></div></td>`;
    const t = trend.get(o.id)!;
    const delta = Math.round((t.at(-1)! - t.at(-2)!) * 100);
    return `<tr${r.seed === SETTINGS.playoffTeams ? ' class="cut"' : ""}><td class="rk" data-v="${r.seed}">${r.seed}</td><td data-v="${esc(own(o.id).team)}">${who(o.id)} ${status}</td><td class="num" data-v="${r.w}">${r.w}-${r.l}${r.t ? `-${r.t}` : ""}</td>
${cell(o.playoffs)}${cell(o.bye)}${cell(o.title)}<td data-v="${delta}"><div style="display:flex;align-items:center;gap:8px">${spark(t)}<span class="num ${delta > 0 ? "w" : delta < 0 ? "l" : "muted"}" style="font-size:13px">${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${Math.abs(delta)}</span></div></td></tr>`;
  };
  const rows = [...now].sort((a, b) => s.table.findIndex((r) => r.id === a.id) - s.table.findIndex((r) => r.id === b.id)).map(row).join("");
  const body = `
${pageHead({ kicker: `${CURRENT} · after week ${after} · ${REG_WEEKS - after} regular-season weeks left`, title: "Playoff Chances", lede: `How often each team makes the top six when the rest of the season is played out thousands of times. Updated every Tuesday after scores are verified, from week 8 to the end of the regular season.` })}
${sampleNote("Teams and percentages come from the simulated season and a placeholder model. The real model is still to be chosen.")}
<section class="sec" aria-label="Summary"><div class="tiles">
${tile("Playoff seats", String(SETTINGS.playoffTeams), `Seeds 1 to ${SETTINGS.byes} get a bye`)}
${tile("Safe in every run", String(now.filter((o) => o.playoffs === 1).length), "teams")}
${tile("Out in every run", String(now.filter((o) => o.playoffs === 0).length), "teams")}
${tile("Title favourite", own([...now].sort((a, b) => b.title - a.title)[0]!.id).team, `${pct([...now].sort((a, b) => b.title - a.title)[0]!.title)}% of runs`, "txt hi")}
</div></section>
<section class="sec" aria-labelledby="tb">${secHead("Every team", undefined, "Sorted by current seed. Tap a column to sort. Trend: playoff chance after each week from week 7.", "tb")}
<div class="tbl" style="--tmin:860px"><table class="sortable"><caption class="sr">Playoff chances after week ${after}</caption><thead><tr>${th("Seed", { sort: "num", first: "asc", aria: "ascending" })}${th("Team", { sort: "text" })}${th("W-L", { num: true, sort: "num" })}${th("Playoffs", { sort: "num" })}${th("Top-2 bye", { sort: "num" })}${th("Title", { sort: "num" })}${th("Trend", { sort: "num" })}</tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="sec" aria-labelledby="how">${secHead("How it works", undefined, undefined, "how")}<ul class="rules">
<li><span><b>Played-out seasons.</b> Each remaining game is played out many times using each team's scoring so far, then the standings, seeds and playoff bracket are worked out with the league's own tiebreaks.</span></li>
<li><span><b>"In every run" is not "clinched".</b> Clinching is checked separately, game by game, and shown only when no result can change it.</span></li>
<li><span><b>From week 8.</b> Earlier in the season there isn't enough scoring to say much, so the page shows the schedule instead.</span></li></ul></section>`;
  return page({ title: "Playoff Chances", nav: "odds", route: "/playoff-chances", body });
}

// ---------------------------------------------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------------------------------------------

export function adminHome() {
  const body = `
${pageHead({ kicker: "Admin", title: "Admin home", lede: "What needs you today, then everything else." })}
${sampleNote("Job runs, backups, articles and admins on these pages are made up to show the layout.")}
<section class="sec" aria-labelledby="nd">${secHead("Needs you", undefined, undefined, "nd")}
<ul class="checks panel" style="padding:14px 14px 14px 10px">
<li class="warn"><span><b>1 article held.</b> Power Rankings, week 11: the fact check found a record that doesn't match the table. <a href="../admin-schedule/admin-schedule.html">Review it</a>.</span></li>
<li class="ok"><span>All ${CURRENT - FIRST} finished seasons verified; ${CURRENT} verified through week ${LIVE_WEEK - 1}.</span></li>
<li class="ok"><span>No failed jobs in the last 7 days.</span></li>
<li class="ok"><span>Last backup: today, 3:00 AM (restore check passed).</span></li></ul></section>
<section class="sec" aria-labelledby="ov">${secHead("Overview", undefined, undefined, "ov")}<div class="tiles">
${tile("Seasons", `${CURRENT - FIRST + 1}`, `${CURRENT - FIRST} verified · ${CURRENT} in progress`)}
${tile("Next job", "Backup", "Tue 3:00 AM", "txt")}
${tile("Next article", "Recap", "Drafted Tue 6:00 · out 9:00", "txt")}
${tile("Hardware", "Cards", "Points hidden for guests", "txt")}
</div></section>
<section class="sec" aria-labelledby="go">${secHead("Go to", undefined, undefined, "go")}<div class="grid" style="--min:240px">
${[
  ["Data health", "Season checks, imports, jobs and backups", "../admin-health/admin-health.html"],
  ["Articles", "Publishing schedule and held articles", "../admin-schedule/admin-schedule.html"],
  ["Hardware", "Cards or rings, guest points, award status", "../admin-hardware/admin-hardware.html"],
  ["Admins", "Who can sign in, and their roles", "../admin-admins/admin-admins.html"],
  ["Audit log", "Every sign-in and change", "../admin-audit/admin-audit.html"],
]
  .map(([t, d, h]) => `<a class="panel card" href="${h}"><h3>${t}</h3><p class="muted">${d}</p></a>`)
  .join("")}</div></section>`;
  return adminPage({ title: "Admin home", nav: "admin", route: "/admin", body });
}

export function adminHealth() {
  const rows = SEASONS.map((s) => {
    const inc = s.games.filter((g) => g.incomplete).length;
    const ok = true;
    return `<tr><td class="num"><b>${s.year}</b></td><td>${s.complete ? "complete" : "in progress"}</td><td>${ok ? '<span class="tag ok">Yes</span>' : '<span class="tag bad">No</span>'}</td><td>${s.year <= 2016 ? "partial" : "full"}</td><td class="num">${inc}</td><td class="num">${s.year <= 2016 ? Math.max(0, inc - 3) : 0}</td><td>${s.year >= 2019 ? "Match ESPN" : "None from ESPN"}</td><td class="mono" style="font-size:13px">${s.complete ? "Nov 2, 2026, 4:10 AM" : "Nov 30, 2026, 5:00 AM"}</td></tr>`;
  }).join("");
  const jobs = [
    ["refresh-season #412", "done", "1/3", "Tue Nov 24, 5:00 AM", "Tue Nov 24, 5:02 AM", ""],
    ["backup #418", "done", "1/3", "Mon Nov 30, 3:00 AM", "Mon Nov 30, 3:01 AM", ""],
    ["prune-sessions #419", "done", "1/3", "Mon Nov 30, 3:30 AM", "Mon Nov 30, 3:30 AM", ""],
    ["test-job #420", "failed", "3/3", "Mon Nov 30, 9:12 AM", "Mon Nov 30, 9:18 AM", "Asked to fail (test)"],
    ["backup #421", "queued", "0/3", "Tue Dec 1, 3:00 AM", "—", ""],
  ]
    .map((j) => `<tr${j[1] === "failed" ? ' style="color:var(--loss)"' : ""}><td><b>${j[0]}</b></td><td>${j[1] === "done" ? '<span class="tag ok">done</span>' : j[1] === "failed" ? '<span class="tag bad">failed</span>' : '<span class="tag">queued</span>'}</td><td class="num">${j[2]}</td><td class="mono" style="font-size:13px">${j[3]}</td><td class="mono" style="font-size:13px">${j[4]}</td><td>${j[5]}</td></tr>`)
    .join("");
  const body = `
${pageHead({ kicker: "Admin", title: "Data health" })}
${sampleNote("Season rows are generated; jobs, times and backups are made up.")}
<ul class="checks panel" style="padding:14px 14px 14px 10px;margin-top:18px">
<li class="ok"><span>All ${SEASONS.length} seasons verified</span></li><li class="warn"><span>1 failed job (a test). See Jobs.</span></li>
<li class="ok"><span>ESPN cookies are set on this server</span></li><li class="ok"><span>Last backup: Mon Nov 30, 3:01 AM (14.2 MB)</span></li></ul>
<section class="sec" aria-labelledby="ss">${secHead("Seasons", undefined, undefined, "ss")}
<div class="tbl long" style="--tmin:860px"><table><caption class="sr">Season checks</caption><thead><tr>${th("Season")}${th("Status")}${th("Verified")}${th("Players")}${th("Incomplete lineups", { num: true })}${th("Hand-filled", { num: true })}${th("Moves")}${th("Last ESPN fetch")}</tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="sec" aria-labelledby="jb">${secHead("Jobs", undefined, "Jobs run within a minute of being due. A failing job is retried after 2 and 4 minutes, then marked failed and sent as an alert.", "jb")}
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px"><button class="btn primary" type="button">Refresh this season now</button><button class="btn" type="button">Back up now</button><button class="btn" type="button">Run a test job</button></div>
<div class="tbl" style="--tmin:760px"><table><caption class="sr">Recent jobs</caption><thead><tr>${th("Job")}${th("Status")}${th("Tries", { num: true })}${th("Due")}${th("Finished")}${th("Last error")}</tr></thead><tbody>${jobs}</tbody></table></div></section>`;
  return adminPage({ title: "Data health", nav: "health", route: "/admin/health", body });
}

export function adminHardware() {
  const rows = [...SPEC.awards].sort((x, y) => tierRank(x.tier) - tierRank(y.tier) || y.pts - x.pts)
    .map((a) => {
      const st = AWARD_STATUS[a.id];
      const n = GRANTS.filter((g) => g.awardId === a.id).length;
      return `<tr><td><div style="display:flex;align-items:center;gap:10px">${mark({ id: a.id, width: 40, caption: false, animate: false, state: st === "disabled" ? "paused" : st === "archived" ? "retired" : "earned" })}<b style="font:700 17px/1.1 var(--display);text-transform:uppercase">${esc(a.name)}</b></div></td><td>${tierTag(a.tier)}</td><td class="num">${esc(a.ptsLabel.replace(/-/g, "−"))}</td><td class="num">${n}</td>
<td><label class="sr" for="st-${a.id}">Status of ${esc(a.name)}</label><select id="st-${a.id}" style="width:auto;min-width:140px"><option${st === "enabled" ? " selected" : ""}>Enabled</option><option${st === "disabled" ? " selected" : ""}>Disabled</option><option${st === "archived" ? " selected" : ""}>Archived</option></select></td></tr>`;
    })
    .join("");
  const body = `
${pageHead({ kicker: "Admin", title: "Hardware", lede: "How awards look on the public site and which ones are active. Editors and owners can change these; viewers can only look. Every change goes in the audit log." })}
${sampleNote("Award counts are from the simulated league.")}
<form class="sec" aria-labelledby="ar" onsubmit="return false">${secHead("Art set", undefined, "The whole site uses one. Visitors can't switch it.", "ar")}
<fieldset style="border:0;padding:0;margin:0"><legend class="sr">Art set</legend><div class="radio-cards">
<label><span class="top"><input type="radio" name="style" value="cards" checked> Chrome cards</span><span class="muted" style="font-size:14px">Trading cards. Best on shelves and award pages. Default.</span><span style="display:flex;gap:14px">${mark({ id: "the-champs-cup", width: 96, only: "cards" })}${mark({ id: "the-sacko", width: 96, only: "cards" })}</span></label>
<label><span class="top"><input type="radio" name="style" value="rings"> Halo rings</span><span class="muted" style="font-size:14px">Ring tops. Stay readable small, in tables and lists.</span><span style="display:flex;gap:14px">${mark({ id: "the-champs-cup", width: 96, only: "rings" })}${mark({ id: "the-sacko", width: 96, only: "rings" })}</span></label>
</div></fieldset>
<div class="switchrow" style="margin-top:12px"><div><b>Points for guests</b><p class="muted" style="font-size:14px">Show award points and Hardware Scores to visitors. Admins always see them.</p></div>
<div class="seg" role="radiogroup" aria-label="Points for guests"><label style="display:flex;align-items:center;gap:6px;padding:0 12px;min-height:42px;cursor:pointer"><input type="radio" name="pts" checked style="accent-color:var(--gold)"> Hidden</label><label style="display:flex;align-items:center;gap:6px;padding:0 12px;min-height:42px;cursor:pointer;border-left:1px solid var(--line)"><input type="radio" name="pts" style="accent-color:var(--gold)"> Shown</label></div></div>
<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="submit">Save</button><span class="muted" style="font-size:13px;align-self:center">Last changed by sample-admin, Nov 30, 10:14 AM</span></div></form>
<section class="sec" aria-labelledby="as">${secHead("Award status", undefined, "Disabled: no new grants, earned trophies show as paused. Archived: hidden from the catalog, earned trophies show as retired. Nothing earned is ever removed.", "as")}
<div class="tbl long" style="--tmin:640px"><table><caption class="sr">Award status</caption><thead><tr>${th("Award")}${th("Tier")}${th("Points", { num: true })}${th("Granted", { num: true })}${th("Status")}</tr></thead><tbody>${rows}</tbody></table></div>
<div style="margin-top:14px"><button class="btn primary" type="button">Save statuses</button></div></section>
<section class="sec" aria-labelledby="vw">${secHead("What a viewer sees", undefined, undefined, "vw")}<div class="readonly">Viewer accounts see this page read-only: the radios, selects and Save buttons are disabled, with this note at the top.</div></section>`;
  return adminPage({ title: "Hardware", nav: "hardware", route: "/admin/hardware", body });
}

export function adminAdmins() {
  const admins = [
    ["sample-admin", "owner", "Nov 30, 2026, 10:02 AM", "Nov 2, 2026"],
    ["sample-editor", "editor", "Nov 28, 2026, 8:41 PM", "Nov 5, 2026"],
    ["sample-viewer", "viewer", "Nov 12, 2026, 7:15 PM", "Nov 5, 2026"],
  ];
  const body = `
${pageHead({ kicker: "Admin", title: "Admins", lede: "Owners manage admins and backups. Editors manage content and run jobs. Viewers can only look." })}
${sampleNote("Admin names and times are made up.")}
<section class="sec" aria-labelledby="ls">${secHead("Who can sign in", undefined, undefined, "ls")}
<div class="tbl" style="--tmin:640px"><table><caption class="sr">Admins</caption><thead><tr>${th("Username")}${th("Role")}${th("Last sign-in")}${th("Added")}${th("")}</tr></thead><tbody>${admins
    .map((a) => `<tr><td><b>${a[0]}</b>${a[0] === "sample-admin" ? ' <span class="tag">you</span>' : ""}</td><td><span class="tag ${a[1] === "owner" ? "gold" : ""}">${a[1]}</span></td><td class="mono" style="font-size:13px">${a[2]}</td><td class="mono" style="font-size:13px">${a[3]}</td><td><div style="display:flex;gap:6px;justify-content:flex-end"><button class="btn sm" type="button">Reset password</button>${a[0] === "sample-admin" ? "" : '<button class="btn sm danger" type="button">Remove</button>'}</div></td></tr>`)
    .join("")}</tbody></table></div></section>
<form class="sec panel" aria-labelledby="ad" onsubmit="return false" style="display:grid;gap:14px;max-width:560px">
<h2 id="ad" style="font-size:22px">Add an admin</h2>
<label class="field"><span>Username</span><input type="text" autocomplete="off" placeholder="lowercase, no spaces"></label>
<label class="field"><span>Role</span><select><option>Viewer</option><option>Editor</option><option>Owner</option></select><small>Start with the least access that does the job.</small></label>
<label class="field"><span>Temporary password</span><input type="password" autocomplete="new-password"><small>At least 12 characters. They choose their own when they first sign in.</small></label>
<div><button class="btn primary" type="submit">Add admin</button></div></form>`;
  return adminPage({ title: "Admins", nav: "admins", route: "/admin/admins", body });
}

export function adminAudit() {
  const ev = [
    ["Nov 30, 10:14 AM", "sample-admin", "hardware-style-changed", "hardware_style", '{"from":"rings","to":"cards"}'],
    ["Nov 30, 10:02 AM", "sample-admin", "sign-in", "sample-admin", ""],
    ["Nov 30, 9:12 AM", "sample-admin", "job-run", "test-job #420", '{"fail":true}'],
    ["Nov 26, 6:03 AM", "system", "article-held", "power-rankings wk 11", '{"reason":"fact check: record 7-4 ≠ 6-5"}'],
    ["Nov 25, 9:40 PM", "sample-editor", "award-status-changed", "the-horseshoe", '{"from":"enabled","to":"disabled"}'],
    ["Nov 24, 5:02 AM", "system", "season-refreshed", `${CURRENT}`, '{"verified":true,"weeks":11}'],
    ["Nov 12, 7:15 PM", "sample-viewer", "sign-in", "sample-viewer", ""],
    ["Nov 5, 4:20 PM", "sample-admin", "admin-created", "sample-editor", '{"role":"editor"}'],
  ];
  const body = `
${pageHead({ kicker: "Admin", title: "Audit log", lede: "Every sign-in and change, newest first. Nothing here can be edited or deleted." })}
${sampleNote("Entries are made up to show the layout.")}
<form class="sec" onsubmit="return false" style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));align-items:end">
<label class="field"><span>Who</span><select><option>Everyone</option><option>sample-admin</option><option>sample-editor</option><option>system</option></select></label>
<label class="field"><span>Action</span><select><option>All actions</option><option>Sign-ins</option><option>Hardware</option><option>Articles</option><option>Jobs</option><option>Admins</option></select></label>
<label class="field"><span>Search</span><input type="search" placeholder="Target or detail"></label></form>
<div class="tbl long" style="--tmin:820px;margin-top:16px"><table><caption class="sr">Audit log</caption><thead><tr>${th("When")}${th("Who")}${th("Action")}${th("Target")}${th("Detail")}</tr></thead><tbody>${ev
    .map((e) => `<tr><td class="mono" style="font-size:13px;white-space:nowrap">${e[0]}</td><td>${e[1]}</td><td><span class="tag">${e[2]}</span></td><td>${esc(e[3])}</td><td class="mono" style="font-size:12.5px;color:var(--muted)">${esc(e[4])}</td></tr>`)
    .join("")}</tbody></table></div>
<div style="display:flex;justify-content:space-between;margin-top:12px;gap:8px"><button class="btn sm" type="button" disabled>← Newer</button><span class="tnote">1–8 of 8</span><button class="btn sm" type="button" disabled>Older →</button></div>`;
  return adminPage({ title: "Audit log", nav: "audit", route: "/admin/audit", body });
}

export function adminSchedule() {
  const conf = JSON.parse(readFileSync(resolve(__here, "../../leagues/league-of-champs.json"), "utf8")) as {
    schedules: { type: string; label: string; draftDay: number; draftTime: string; publishDay: number; publishTime: string; firstWeek: number; lastWeek: number | null }[];
  };
  const D = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const rows = conf.schedules
    .map((s) => `<tr><td><b>${esc(s.label)}</b></td><td class="mono" style="font-size:13px">${D[s.draftDay]} ${s.draftTime}</td><td class="mono" style="font-size:13px">${D[s.publishDay]} ${s.publishTime}</td><td>${s.firstWeek} to ${s.lastWeek ?? "final"}</td>
<td><label class="sr" for="m-${s.type}">Mode for ${esc(s.label)}</label><select id="m-${s.type}" style="width:auto;min-width:220px"><option selected>Auto, unless held</option><option>Needs approval</option><option>Off</option></select></td></tr>`)
    .join("");
  const queue = [
    ["Power Rankings · week 11", "Held", "Fact check: Team Delta's record is 7-4 in the article, 6-5 in the table.", "bad"],
    ["Weekly Recap · week 12", "Scheduled", "Drafts Tue 6:00 AM, publishes 9:00 AM.", ""],
    ["Waiver Wire · week 13", "Scheduled", "Drafts Wed 6:00 AM, publishes 12:00 PM.", ""],
  ];
  const body = `
${pageHead({ kicker: "Admin", title: "Articles", lede: "When each article is drafted and published (Central time), and anything waiting for you." })}
${sampleNote("The schedule is the league's real config; the queue is made up.")}
<section class="sec" aria-labelledby="q">${secHead("Queue", undefined, undefined, "q")}
<div style="display:grid;gap:10px">${queue
    .map((q) => `<article class="panel edge" style="--tc:${q[3] === "bad" ? "#f87171" : "var(--line-2)"};display:grid;gap:8px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3 style="font-size:20px">${q[0]}</h3><span class="tag ${q[3]}">${q[1]}</span></div><p class="muted" style="font-size:14px">${q[2]}</p>${q[1] === "Held" ? '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" type="button">Read draft</button><button class="btn sm" type="button">Redraft</button><button class="btn sm danger" type="button">Discard</button></div><p class="tnote" style="margin:0">A held article can\'t be published until a redraft passes the fact check.</p>' : ""}</article>`)
    .join("")}</div></section>
<section class="sec" aria-labelledby="sc">${secHead("Schedule", undefined, undefined, "sc")}
<div class="tbl" style="--tmin:760px"><table><caption class="sr">Publishing schedule</caption><thead><tr>${th("Article")}${th("Drafted")}${th("Publishes")}${th("Weeks")}${th("Mode")}</tr></thead><tbody>${rows}</tbody></table></div>
<div style="margin-top:14px"><button class="btn primary" type="button">Save schedule</button></div></section>`;
  return adminPage({ title: "Articles", nav: "schedule", route: "/admin/articles", body });
}

// ---------------------------------------------------------------------------------------------------------------
// Design system
// ---------------------------------------------------------------------------------------------------------------

export function designSystem() {
  const swatch = (name: string, hex: string, use: string) =>
    `<div class="panel" style="display:grid;grid-template-columns:52px 1fr;gap:12px;align-items:center;padding:10px"><span style="width:52px;height:52px;border-radius:6px;background:${hex};border:1px solid var(--line-2)"></span><div style="min-width:0"><b style="font:700 16px/1.1 var(--display);text-transform:uppercase">--${name}</b><div class="mono" style="font-size:12.5px;color:var(--muted)">${hex}</div><div style="font-size:13px">${use}</div></div></div>`;
  const USE: Record<string, string> = {
    ink: "Page background",
    "ink-2": "Panels, cards, table headers",
    "ink-3": "Raised: tags, bars, menu items",
    line: "Borders and dividers",
    "line-2": "Stronger borders, buttons",
    paper: "Main text, selected segment",
    muted: "Secondary text and labels",
    gold: "Accent: kickers, focus ring, links, primary button",
    win: "Wins, success, live",
    loss: "Losses, penalties (text)",
    "loss-edge": "Error borders, sample notice",
    info: "Info text (rare)",
  };
  const pairs: [string, string, string][] = [
    ["paper", "ink", "Body text"],
    ["paper", "ink-2", "Text on panels"],
    ["muted", "ink", "Secondary text"],
    ["muted", "ink-2", "Secondary on panels"],
    ["muted", "ink-3", "Tags"],
    ["gold", "ink", "Kickers, links"],
    ["gold", "ink-2", "Gold on panels"],
    ["ink", "gold", "Primary button"],
    ["win", "ink-2", "Win text"],
    ["loss", "ink-2", "Loss text"],
    ["ink", "paper", "Selected segment"],
  ];
  const cRows = pairs
    .map(([fg, bg, use]) => {
      const r = contrast(COLORS[fg as keyof typeof COLORS], COLORS[bg as keyof typeof COLORS]);
      return `<tr><td><span style="display:inline-block;padding:4px 10px;border-radius:4px;background:${COLORS[bg as keyof typeof COLORS]};color:${COLORS[fg as keyof typeof COLORS]};border:1px solid var(--line)">Aa 123</span></td><td class="mono" style="font-size:13px">${fg} on ${bg}</td><td>${use}</td><td class="num">${r.toFixed(1)}:1</td><td>${r >= 4.5 ? '<span class="tag ok">Passes</span>' : '<span class="tag bad">Fails</span>'}</td></tr>`;
    })
    .join("");
  const tiers = TIER_ORDER.map((t) => {
    const r = contrast(TIER_COLOR[t], COLORS["ink-2"]);
    return `<div class="panel edge tc-${t}" style="display:grid;gap:4px"><b style="font:700 18px/1 var(--display);text-transform:uppercase;color:${TIER_COLOR[t]}">${TIER_LABEL[t]}</b><span class="mono" style="font-size:12.5px;color:var(--muted)">--t-${t} · ${TIER_COLOR[t]}</span><span style="font-size:13px">Ring stone: ${ringStone(t)} · <span class="mono">${r.toFixed(1)}:1</span> on panels</span></div>`;
  }).join("");
  const type = TYPE_SCALE.map(
    (t) =>
      `<tr><td class="mono" style="font-size:13px;white-space:nowrap">${t.name}</td><td><span style="font:${t.css};${t.upper ? "text-transform:uppercase;letter-spacing:.02em" : ""}">${t.name.startsWith("mono") ? "152.42 · +100" : t.name === "stat" ? "7-4" : "Champs Cup final"}</span></td><td style="font-size:14px">${t.use}</td><td class="mono" style="font-size:12px;color:var(--muted)">${esc(t.css)}</td></tr>`,
  ).join("");
  const s = season(CURRENT);
  const fin = season(2015).games.find((g) => g.kind === "reg" && g.incomplete)!;
  const liveG = s.games.find((g) => g.kind === "reg" && g.week === LIVE_WEEK)!;
  const finalG = s.games.find((g) => g.kind === "reg" && g.week === LIVE_WEEK - 1)!;
  const mini = { ...s, table: s.table.slice(0, 7) } as Season;
  const block = (id: string, title: string, note: string, content: string) =>
    `<section class="sec" aria-labelledby="${id}">${secHead(title, undefined, note, id)}${content}</section>`;
  const toc = [
    ["c", "Colour"],
    ["ct", "Contrast"],
    ["tr", "Tier colours"],
    ["ty", "Type"],
    ["ly", "Layout"],
    ["hd", "Header & title"],
    ["sn", "Sample notice"],
    ["ti", "Stat tiles"],
    ["bt", "Buttons & controls"],
    ["fm", "Forms"],
    ["tg", "Tags"],
    ["tb", "Tables"],
    ["mu", "Matchups"],
    ["br", "Bracket"],
    ["hw", "Hardware"],
    ["ar", "Articles"],
    ["st", "States"],
    ["ls", "Lists"],
  ];
  const body = `
${pageHead({ kicker: "League Desk · design system · Nov 30, 2026", title: "Design system", lede: "Every colour, type size and shared building block for the League Desk site, taken from the hardware catalog Eric liked. Every page mockup uses only what is on this page. Dark only, phone first.", extra: '<span class="ver">v1 · for review</span>' })}
${sampleNote("Teams and numbers in the examples are simulated (Owner A, Team Alpha).")}
<nav aria-label="On this page" class="chips" style="margin-top:22px">${toc.map(([id, l]) => `<a class="btn sm" href="#${id}">${l}</a>`).join("")}</nav>

${block("c", "Colour", "Tokens go into globals.css as CSS variables (Tailwind v4 @theme).", `<div class="grid" style="--min:250px">${Object.entries(COLORS).map(([k, v]) => swatch(k, v, USE[k] ?? "")).join("")}</div>`)}
${block("ct", "Contrast", "Every text pair the pages use. 4.5:1 or better.", `<div class="tbl" style="--tmin:600px"><table><thead><tr>${th("Sample")}${th("Pair")}${th("Used for")}${th("Ratio", { num: true })}${th("AA")}</tr></thead><tbody>${cRows}</tbody></table></div>`)}
${block("tr", "Tier colours", "Shown as a 3px left edge, a label colour, or a legend chip. Never the only way to tell tiers apart: the name is always written.", `<div class="grid" style="--min:220px">${tiers}</div>`)}
${block("ty", "Type", "Barlow Condensed for headings, labels and buttons (uppercase). Source Serif 4 for reading. JetBrains Mono for numbers, so columns line up.", `<div class="tbl" style="--tmin:720px"><table><thead><tr>${th("Token")}${th("Sample")}${th("Use")}${th("CSS")}</tr></thead><tbody>${type}</tbody></table></div>`)}
${block("ly", "Layout", "", `<ul class="rules"><li><span><b>One column, 1120px max,</b> 16px side gutters at every width. Grids drop to one column on phones.</span></li><li><span><b>Phone first:</b> every page works at 390px wide with no sideways scrolling. Wide tables and the bracket scroll inside their own box.</span></li><li><span><b>Tap targets 40px or more.</b> Buttons are 42px tall; nav links and menu items 44 to 48px.</span></li><li><span><b>Nav collapses to a Menu button under 880px.</b> It is a native disclosure, so it works without JavaScript.</span></li><li><span><b>Radius 8px</b> for panels, 6px for controls, 2px for tags. Spacing steps: 4, 8, 12, 16, 24, 44.</span></li><li><span><b>Motion:</b> only earned hardware moves, plus the live dot. Reduce motion turns all of it off.</span></li></ul>`)}
${block("hd", "Header & page title", "The header at the top of this page is the real one: sticky, brand on the left, six links. Under 880px it becomes the Menu button. The admin header is plainer, with its own nav row.", `<div class="panel">${pageHead({ crumbs: '<a href="#">Seasons</a> / 2025', kicker: "Kicker · gold, tracked caps", title: "Page title", lede: "Lede in muted serif, one or two sentences that say what the page is for." })}</div>
<div style="margin-top:16px">${secHead("Section heading", { href: "#", label: "Link to more" }, "Optional note under the rule.")}</div>`)}
${block("sn", "Sample data notice", "Required on every mockup and on any real page showing placeholder data. Dashed red so it can't be mistaken for content.", sampleNote("These managers and counts are made up to show the layout."))}
${block("ti", "Stat tiles", "Label in caps; value in Barlow (counts, records) or mono (points); a short sub line. A gold edge marks the headline tile.", `<div class="tiles">${tile("Leader", "Team Alpha", "8-3 · 1,402.64 pts", "hi txt")}${tile("Record", "112-71", ".612 win %")}${tile("High game", "187.42", "Team Echo · week 6", "m")}${tile("Playoff seats", String(SETTINGS.playoffTeams), `Seeds 1 to ${SETTINGS.byes} get a bye`)}</div>`)}
${block("bt", "Buttons, segmented buttons, tabs, chips", "Segmented buttons switch a view on the page (aria-pressed). Tabs switch panels (role=tab, arrow keys). Chips filter lists.", `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><button class="btn primary" type="button">Primary</button><button class="btn" type="button">Secondary</button><button class="btn danger" type="button">Remove</button><button class="btn" type="button" disabled>Disabled</button><button class="btn sm" type="button">Small</button></div>
<div style="display:flex;flex-wrap:wrap;gap:16px;margin-top:16px;align-items:center"><div class="seg" role="tablist" aria-label="Example tabs"><button type="button" role="tab" aria-selected="true" aria-controls="ex1" id="ex1t">Standings</button><button type="button" role="tab" aria-selected="false" aria-controls="ex2" id="ex2t" tabindex="-1">Results</button><button type="button" role="tab" aria-selected="false" aria-controls="ex3" id="ex3t" tabindex="-1">Playoffs</button></div>
<div id="ex1" role="tabpanel" aria-labelledby="ex1t" class="muted">Panel one</div><div id="ex2" role="tabpanel" aria-labelledby="ex2t" class="muted" hidden>Panel two</div><div id="ex3" role="tabpanel" aria-labelledby="ex3t" class="muted" hidden>Panel three</div></div>
<div class="chips" style="margin-top:16px" role="group" aria-label="Example filter"><button type="button" aria-pressed="true">All</button><button type="button" aria-pressed="false">Weekly Recap</button><button type="button" aria-pressed="false">Power Rankings</button></div>`)}
${block("fm", "Forms", "Admin only for now (the public site is read-only). Every field has a visible label.", `<div class="grid" style="--min:260px"><label class="field"><span>Username</span><input type="text" placeholder="lowercase, no spaces"><small>Help text sits under the field.</small></label><label class="field"><span>Role</span><select><option>Viewer</option><option>Editor</option></select></label><label class="field"><span>Search</span><input type="search" placeholder="Search the archive"></label></div>
<div class="radio-cards" style="margin-top:16px"><label><span class="top"><input type="radio" name="dsr" checked> Option one</span><span class="muted" style="font-size:14px">Radio cards for a big either/or choice.</span></label><label><span class="top"><input type="radio" name="dsr"> Option two</span><span class="muted" style="font-size:14px">The chosen card gets a gold border.</span></label></div>`)}
${block("tg", "Tags & status", "Small mono labels. Colour plus words, never colour alone.", `<div class="tags"><span class="tag">Neutral</span><span class="tag gold">Champion</span><span class="tag ok">Verified</span><span class="tag warn">Some lineups incomplete</span><span class="tag bad">Sacko</span><span class="tag live">Live</span><span class="tag ok">Fact-checked</span><span class="tag">Paused</span><span class="tag">Retired</span>${tierTag("dynasty")}${tierTag("allpro")}</div>
<p style="margin-top:12px"><span class="inc">Lineup incomplete · player points not shown</span> <span class="muted" style="font-size:14px">— the marker for 2013 to 2016 sides ESPN left short.</span></p>`)}
${block("tb", "Tables", "Sortable headers are buttons with aria-sort. The header sticks while the table scrolls inside its own box (use .long on long lists). Numbers right-aligned in mono. The dashed gold line marks the playoff cut.", standingsTable(mini))}
${block("mu", "Matchup cards", "Final, live, and a side with an incomplete lineup. The loser's name and score drop to muted; the score is always written, never just coloured.", `<div class="grid" style="--min:300px">${matchup(finalG, { label: `Week ${LIVE_WEEK - 1} · Final` })}${matchup(liveG, { label: `Week ${LIVE_WEEK}` })}${matchup(fin, { label: "2015 · Week " + fin.week })}</div>`)}
${block("br", "Bracket", "Scrolls sideways inside its box on phones.", bracket(season(2025)))}
${block("hw", "Hardware marks", "HardwareMark in the admin's art set (use Review controls, bottom right, to preview cards or rings and guest points). The name is always written under the art; points only when the admin shows them.", `
<h3 style="font-size:18px;color:var(--muted);margin:6px 0 12px">States</h3><div class="shelf" style="--w:120px">${mark({ id: "the-champs-cup", width: 120, sub: "Earned · moves" })}${mark({ id: "the-champs-cup", width: 120, state: "locked", sub: "Not earned (catalog, cabinet)" })}${mark({ id: "the-horseshoe", width: 120, state: "paused", sub: "Award disabled · kept" })}${mark({ id: "original", width: 120, state: "retired", sub: "Award archived · kept" })}</div>
<h3 style="font-size:18px;color:var(--muted);margin:26px 0 12px">Sizes</h3><div style="display:flex;flex-wrap:wrap;gap:22px;align-items:end">${[40, 64, 96, 150].map((w) => mark({ id: "dynasty", width: w, caption: w >= 64, sub: `${w}px`, animate: w >= 96 })).join("")}<p class="muted" style="font-size:14px;max-width:34ch">40px in tables, with the name in the next cell. 64px in owner cards. 96 to 120px on shelves. 150px for a featured award. Cards need 80px for their own text; rings read down to 32px.</p></div>
<h3 style="font-size:18px;color:var(--muted);margin:26px 0 12px">Count and ladder</h3><div class="shelf" style="--w:110px">${mark({ id: "gameball", width: 110, count: 7, sub: "7 times, 2019–2026" })}${(["bronze", "silver", "gold"] as const).map((st) => mark({ id: "career-wins", step: st, width: 110, sub: `${st === "bronze" ? 50 : st === "silver" ? 100 : 150} wins` })).join("")}</div>`)}
${block("ar", "Articles", "Story card, byline and the fact-check box.", `<div class="cols c21">${storyCard(ARTICLES[0]!, true)}<div class="factbox"><h2 style="font-size:20px">Fact check · passed</h2><p style="font-size:14px;margin-top:6px">16 numbers and 10 team names checked. All match.</p></div></div>`)}
${block("st", "Empty, loading and error states", "Same box, three moods. Always say what happened and what comes next.", `<div class="grid" style="--min:280px">
<div class="state"><span class="ico" aria-hidden="true"></span><h3>No playoff chances yet</h3><p>They start in week 8, once there is enough scoring to go on. Until then, here's the schedule.</p></div>
<div class="state" aria-busy="true" aria-label="Loading"><div class="sk" style="width:60%;height:22px"></div><div class="sk" style="width:90%;height:14px"></div><div class="sk" style="width:80%;height:14px"></div><div class="sk" style="width:40%;height:42px;margin-top:6px"></div></div>
<div class="state err" role="alert"><span class="ico" aria-hidden="true"></span><h3>This season isn't verified</h3><p>Its scores don't add up to ESPN's totals yet, so it's hidden. The admin has been told.</p></div>
<div class="state warn"><span class="ico" aria-hidden="true" style="border-color:var(--gold)"></span><h3>Lineup incomplete</h3><p>ESPN's history is missing part of this starting lineup, so player points aren't shown. The score and result are still ESPN's own.</p></div></div>`)}
${block("ls", "Lists", "Diamond bullets for rules and explanations; check lists for status.", `<div class="cols c2"><ul class="rules"><li><span><b>Verified seasons only.</b> A rule in bold, then the detail.</span></li><li><span><b>Ties share.</b> Exact ties to the hundredth give the award to everyone tied.</span></li></ul><ul class="checks"><li class="ok"><span>All good</span></li><li class="warn"><span>Needs a look</span></li><li class="bad"><span>Failed</span></li></ul></div>`)}`;
  return page({ title: "Design system", nav: "", route: "—", body, art: true, pts: true })
    .replace(/href="\.\.\/([a-z-]+)\//g, 'href="./$1/');
}

export { TIER_ORDER };
