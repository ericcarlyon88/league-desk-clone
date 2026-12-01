"use client";
/**
 * Interactive league insights: the rivalry grid, close games and blowouts, schedule swaps, perfect-lineup standings
 * and the trade report card. Pages compute the numbers on the server from verified data and pass plain rows here;
 * these components only filter, sort, highlight and open details.
 */
import { useMemo, useState } from "react";
import { pts, record } from "@/lib/site/format";

export type Person = { id: number; name: string; short: string; color: string; current?: boolean };
/** One game between two owners: a's and b's scores, in hundredths. */
export type PairGame = { a: number; b: number; season: number; week: number; playoff: boolean; as: number; bs: number };
type Rec = { w: number; l: number; t: number; pf: number; pa: number; n: number };
const empty = (): Rec => ({ w: 0, l: 0, t: 0, pf: 0, pa: 0, n: 0 });
const share = (r: Rec) => (r.n ? (r.w + r.t / 2) / r.n : 0.5);
const pctLabel = (r: Rec) => (r.n ? `${Math.round(share(r) * 100)}%` : "—");

function Chip({ p, size = 26 }: { p: Person; size?: number }) {
  return (
    <i className="chip" aria-hidden style={{ "--c": p.color, "--s": `${size}px` } as React.CSSProperties}>
      {p.short}
    </i>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Background for a cell from a win share: green above .500, red below, stronger with more games. */
function heat(r: Rec) {
  if (!r.n) return undefined;
  const d = share(r) - 0.5;
  const a = Math.min(0.55, Math.abs(d) * 1.1) * Math.min(1, 0.4 + r.n / 12);
  return `color-mix(in srgb, ${d >= 0 ? "var(--win)" : "var(--loss)"} ${Math.round(a * 100)}%, transparent)`;
}

type Mode = "all" | "regular" | "playoffs";
const MODES: { id: Mode; label: string }[] = [
  { id: "all", label: "All games" },
  { id: "regular", label: "Regular season" },
  { id: "playoffs", label: "Playoffs" },
];

// ---------------------------------------------------------------------------------------------------------------
// Rivalries
// ---------------------------------------------------------------------------------------------------------------

export function RivalryGrid({ owners, games }: { owners: Person[]; games: PairGame[] }) {
  const [mode, setMode] = useState<Mode>("all");
  const [onlyCurrent, setOnlyCurrent] = useState(true);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [pair, setPair] = useState<[number, number] | null>(null);
  const shown = owners.filter((o) => !onlyCurrent || o.current);
  const byId = new Map(owners.map((o) => [o.id, o]));
  const list = useMemo(() => games.filter((g) => mode === "all" || (mode === "playoffs") === g.playoff), [games, mode]);

  const cells = useMemo(() => {
    const m = new Map<string, Rec>();
    const add = (x: number, y: number, us: number, them: number) => {
      const k = `${x}:${y}`;
      const r = m.get(k) ?? empty();
      r.n++;
      r.pf += us;
      r.pa += them;
      if (us > them) r.w++;
      else if (us < them) r.l++;
      else r.t++;
      m.set(k, r);
    };
    for (const g of list) {
      add(g.a, g.b, g.as, g.bs);
      add(g.b, g.a, g.bs, g.as);
    }
    return m;
  }, [list]);
  const cell = (x: number, y: number) => cells.get(`${x}:${y}`) ?? empty();

  // The pairs worth a look, from the games in this mode.
  const rivalries = useMemo(() => {
    const pairs: { a: number; b: number; r: Rec; streak: { who: number; n: number } }[] = [];
    for (const a of owners) for (const b of owners) {
      if (a.id >= b.id) continue;
      const r = cell(a.id, b.id);
      if (!r.n) continue;
      const gs = list.filter((g) => (g.a === a.id && g.b === b.id) || (g.a === b.id && g.b === a.id)).sort((x, y) => y.season - x.season || y.week - x.week);
      let who = 0, n = 0;
      for (const g of gs) {
        const [us, them] = g.a === a.id ? [g.as, g.bs] : [g.bs, g.as];
        const winner = us > them ? a.id : us < them ? b.id : 0;
        if (!winner) break;
        if (!who) who = winner;
        if (winner !== who) break;
        n++;
      }
      pairs.push({ a: a.id, b: b.id, r, streak: { who, n } });
    }
    const most = [...pairs].sort((x, y) => y.r.n - x.r.n)[0];
    const closest = pairs.filter((p) => p.r.n >= 6).sort((x, y) => Math.abs(x.r.w - x.r.l) - Math.abs(y.r.w - y.r.l) || y.r.n - x.r.n)[0];
    const lopsided = pairs.filter((p) => p.r.n >= 5).sort((x, y) => Math.abs(share(y.r) - 0.5) - Math.abs(share(x.r) - 0.5) || y.r.n - x.r.n)[0];
    const streak = pairs.filter((p) => byId.get(p.a)?.current && byId.get(p.b)?.current).sort((x, y) => y.streak.n - x.streak.n)[0];
    return { most, closest, lopsided, streak };
  }, [owners, list, cells]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = (id: number) => byId.get(id)?.name ?? "Former owner";
  const pick = (a: number, b: number) => setPair([a, b]);
  const card = (title: string, p: (typeof rivalries)["most"], line: (p: NonNullable<(typeof rivalries)["most"]>) => string) =>
    p ? (
      <button type="button" className="ins-card" onClick={() => pick(p.a, p.b)}>
        <span className="lbl">{title}</span>
        <b>{name(p.a)} v {name(p.b)}</b>
        <span>{line(p)}</span>
      </button>
    ) : null;

  return (
    <div>
      <div className="ins-cards">
        {card("Most played", rivalries.most, (p) => `${p.r.n} games · ${record(p.r.w, p.r.l, p.r.t)}`)}
        {card("Closest series", rivalries.closest, (p) => `${record(p.r.w, p.r.l, p.r.t)} in ${p.r.n} games`)}
        {card("Most one-sided", rivalries.lopsided, (p) => `${record(p.r.w, p.r.l, p.r.t)} · ${pctLabel(p.r)} for ${name(share(p.r) >= 0.5 ? p.a : p.b).split(" ")[0]}`)}
        {card("Longest active streak", rivalries.streak, (p) => `${name(p.streak.who)} has won ${p.streak.n} straight`)}
      </div>

      <div className="ins-controls">
        <Seg label="Which games" value={mode} options={MODES} onChange={setMode} />
        <label className="ins-check">
          <input type="checkbox" checked={onlyCurrent} onChange={(e) => setOnlyCurrent(e.target.checked)} /> Current owners only
        </label>
      </div>

      <div className="tbl ins-matrix-wrap">
        <table className="ins-matrix" style={{ "--n": shown.length } as React.CSSProperties} onMouseLeave={() => setHover(null)}>
          <caption className="sr">Head-to-head records: each row's record against each column</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr">Owner</span></th>
              {shown.map((o, c) => (
                <th key={o.id} scope="col" className={hover?.c === c ? "hl" : undefined} title={o.name}>
                  <Chip p={o} size={24} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={row.id}>
                <th scope="row" className={hover?.r === r ? "hl" : undefined}>
                  <span className="ins-row"><Chip p={row} size={24} /><span>{row.name}</span></span>
                </th>
                {shown.map((col, c) => {
                  if (row.id === col.id) return <td key={col.id} className="self" aria-label="Same owner" />;
                  const x = cell(row.id, col.id);
                  const on = pair && pair[0] === row.id && pair[1] === col.id;
                  return (
                    <td key={col.id} className={[hover && (hover.r === r || hover.c === c) ? "hl" : "", on ? "on" : ""].join(" ").trim() || undefined} style={{ background: heat(x) }}>
                      {x.n ? (
                        <button type="button" onMouseEnter={() => setHover({ r, c })} onFocus={() => setHover({ r, c })} onClick={() => pick(row.id, col.id)} aria-label={`${row.name} against ${col.name}: ${record(x.w, x.l, x.t)}`}>
                          {x.w}-{x.l}{x.t ? `-${x.t}` : ""}
                        </button>
                      ) : (
                        <span className="muted">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tnote">Each row&rsquo;s record against each column. Green: the row owner leads the series; red: trails. Tap a square for every game between them.</p>

      {pair && <Series a={byId.get(pair[0])!} b={byId.get(pair[1])!} games={list.filter((g) => (g.a === pair[0] && g.b === pair[1]) || (g.a === pair[1] && g.b === pair[0]))} onClose={() => setPair(null)} />}
    </div>
  );
}

function Series({ a, b, games, onClose }: { a: Person; b: Person; games: PairGame[]; onClose: () => void }) {
  const rows = [...games].sort((x, y) => y.season - x.season || y.week - x.week).map((g) => (g.a === a.id ? { ...g, us: g.as, them: g.bs } : { ...g, us: g.bs, them: g.as }));
  const r = rows.reduce((acc, g) => {
    acc.n++;
    acc.pf += g.us;
    acc.pa += g.them;
    if (g.us > g.them) acc.w++;
    else if (g.us < g.them) acc.l++;
    else acc.t++;
    return acc;
  }, empty());
  const big = [...rows].sort((x, y) => Math.abs(y.us - y.them) - Math.abs(x.us - x.them))[0];
  const tight = [...rows].sort((x, y) => Math.abs(x.us - x.them) - Math.abs(y.us - y.them))[0];
  return (
    <section className="ins-detail" aria-live="polite">
      <header>
        <span className="ins-row"><Chip p={a} /><b>{a.name}</b></span>
        <span className="ins-vs">{record(r.w, r.l, r.t)}</span>
        <span className="ins-row"><b>{b.name}</b><Chip p={b} /></span>
        <button type="button" className="btn sm" onClick={onClose}>Close</button>
      </header>
      <div className="ins-facts">
        <span><b>{r.n}</b> games</span>
        <span><b>{pts(r.n ? Math.round(r.pf / r.n) : 0)}</b> to <b>{pts(r.n ? Math.round(r.pa / r.n) : 0)}</b> a game</span>
        {big && <span>Biggest: <b>{pts(Math.abs(big.us - big.them))}</b> ({big.season} wk {big.week})</span>}
        {tight && <span>Closest: <b>{pts(Math.abs(tight.us - tight.them))}</b> ({tight.season} wk {tight.week})</span>}
      </div>
      <div className="tbl">
        <table style={{ "--tmin": "0px" } as React.CSSProperties}>
          <thead><tr><th>When</th><th className="num">{a.short}</th><th className="num">{b.short}</th><th>Result</th></tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={`${g.season}-${g.week}`}>
                <td>{g.season} · week {g.week}{g.playoff ? <span className="tag gold" style={{ marginLeft: 6 }}>Playoffs</span> : null}</td>
                <td className="num">{pts(g.us)}</td>
                <td className="num">{pts(g.them)}</td>
                <td className={g.us > g.them ? "w" : g.us < g.them ? "l" : ""}>{g.us > g.them ? `${a.name.split(" ")[0]} by ${pts(g.us - g.them)}` : g.us < g.them ? `${b.name.split(" ")[0]} by ${pts(g.them - g.us)}` : "Tie"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Close games and blowouts
// ---------------------------------------------------------------------------------------------------------------

export function CloseGames({ owners, games }: { owners: Person[]; games: PairGame[] }) {
  const [close, setClose] = useState(5);
  const [blow, setBlow] = useState(40);
  const [playoffs, setPlayoffs] = useState(true);
  const [sort, setSort] = useState<"close" | "pct" | "bw" | "bl">("pct");
  const [who, setWho] = useState<number | null>(null);
  const byId = new Map(owners.map((o) => [o.id, o]));
  const sides = useMemo(
    () => games.filter((g) => playoffs || !g.playoff).flatMap((g) => [{ o: g.a, opp: g.b, us: g.as, them: g.bs, g }, { o: g.b, opp: g.a, us: g.bs, them: g.as, g }]),
    [games, playoffs],
  );
  const rows = useMemo(() => {
    const m = new Map<number, { o: number; cw: number; cl: number; bw: number; bl: number }>();
    for (const s of sides) {
      const r = m.get(s.o) ?? { o: s.o, cw: 0, cl: 0, bw: 0, bl: 0 };
      const d = s.us - s.them;
      if (d !== 0 && Math.abs(d) < close * 100) d > 0 ? r.cw++ : r.cl++;
      if (d >= blow * 100) r.bw++;
      if (-d >= blow * 100) r.bl++;
      m.set(s.o, r);
    }
    const p = (r: { cw: number; cl: number }) => (r.cw + r.cl ? r.cw / (r.cw + r.cl) : -1);
    return [...m.values()]
      .filter((r) => byId.has(r.o))
      .sort((a, b) => (sort === "close" ? b.cw + b.cl - (a.cw + a.cl) : sort === "bw" ? b.bw - a.bw : sort === "bl" ? b.bl - a.bl : p(b) - p(a) || b.cw - a.cw));
  }, [sides, close, blow, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = who === null ? [] : sides.filter((s) => s.o === who && (Math.abs(s.us - s.them) < close * 100 || Math.abs(s.us - s.them) >= blow * 100) && s.us !== s.them).sort((x, y) => y.g.season - x.g.season || y.g.week - x.g.week);
  const head = (id: typeof sort, label: string) => (
    <th className="num" aria-sort={sort === id ? "descending" : "none"}><button type="button" onClick={() => setSort(id)}>{label}</button></th>
  );
  return (
    <div>
      <div className="ins-controls">
        <label className="ins-range">
          <span>Close: decided by under <b>{close.toFixed(1)}</b> pts</span>
          <input type="range" min={0.5} max={20} step={0.5} value={close} onChange={(e) => setClose(Number(e.target.value))} />
        </label>
        <label className="ins-range">
          <span>Blowout: won by <b>{blow}</b>+ pts</span>
          <input type="range" min={10} max={100} step={5} value={blow} onChange={(e) => setBlow(Number(e.target.value))} />
        </label>
        <label className="ins-check"><input type="checkbox" checked={playoffs} onChange={(e) => setPlayoffs(e.target.checked)} /> Include playoffs</label>
      </div>
      <div className="tbl">
        <table style={{ "--tmin": "560px" } as React.CSSProperties}>
          <thead><tr><th>Owner</th>{head("pct", "Close W-L")}{head("close", "Close games")}{head("bw", "Blowouts won")}{head("bl", "Blowouts lost")}</tr></thead>
          <tbody>
            {rows.map((r) => {
              const p = byId.get(r.o)!;
              return (
                <tr key={r.o} className={who === r.o ? "sel" : undefined}>
                  <td><button type="button" className="ins-row linkish" onClick={() => setWho(who === r.o ? null : r.o)} aria-pressed={who === r.o}><Chip p={p} /><span>{p.name}</span></button></td>
                  <td className="num">{record(r.cw, r.cl)} <span className="muted">{r.cw + r.cl ? `${Math.round((r.cw / (r.cw + r.cl)) * 100)}%` : ""}</span></td>
                  <td className="num">{r.cw + r.cl}</td>
                  <td className="num">{r.bw || "—"}</td>
                  <td className="num">{r.bl || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tnote">Every verified game, regular season and championship bracket{playoffs ? "" : " (playoffs left out)"}. Move the sliders to change what counts as close or a blowout; tap an owner for their games.</p>
      {who !== null && (
        <section className="ins-detail" aria-live="polite">
          <header><span className="ins-row"><Chip p={byId.get(who)!} /><b>{byId.get(who)!.name}</b></span><span className="muted">{mine.length} close games and blowouts</span><button type="button" className="btn sm" onClick={() => setWho(null)}>Close</button></header>
          <div className="tbl">
            <table style={{ "--tmin": "0px" } as React.CSSProperties}>
              <thead><tr><th>When</th><th>Against</th><th className="num">Score</th><th>Kind</th></tr></thead>
              <tbody>
                {mine.map((s) => {
                  const d = s.us - s.them;
                  return (
                    <tr key={`${s.g.season}-${s.g.week}`}>
                      <td>{s.g.season} · wk {s.g.week}{s.g.playoff ? " · playoffs" : ""}</td>
                      <td>{byId.get(s.opp)?.name ?? "Former owner"}</td>
                      <td className={`num ${d > 0 ? "w" : "l"}`}>{pts(s.us)}–{pts(s.them)}</td>
                      <td>{Math.abs(d) < close * 100 ? (d > 0 ? "Close win" : "Close loss") : d > 0 ? "Blowout win" : "Blown out"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Schedule swap
// ---------------------------------------------------------------------------------------------------------------

export type SwapTeam = { clubId: number; name: string; person: Person };
export type SwapCell = { w: number; l: number; t: number; weeks: { week: number; foe: string; us: number; them: number }[] };

export function ScheduleSwap({ teams, cells }: { teams: SwapTeam[]; cells: Record<string, SwapCell> }) {
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const get = (a: number, b: number) => cells[`${a}:${b}`]!;
  const wins = (x: SwapCell) => x.w + x.t / 2;
  const colAvg = (b: number) => teams.reduce((s, t) => s + wins(get(t.clubId, b)), 0) / teams.length;
  const toughest = [...teams].sort((x, y) => colAvg(x.clubId) - colAvg(y.clubId))[0];
  const easiest = [...teams].sort((x, y) => colAvg(y.clubId) - colAvg(x.clubId))[0];
  const swing = teams.map((t) => {
    const row = teams.map((b) => wins(get(t.clubId, b.clubId)));
    return { t, best: Math.max(...row), worst: Math.min(...row), real: wins(get(t.clubId, t.clubId)) };
  });
  const biggest = [...swing].sort((x, y) => y.best - y.real - (x.best - x.real))[0];
  const detail = sel ? { a: teams.find((t) => t.clubId === sel[0])!, b: teams.find((t) => t.clubId === sel[1])!, c: get(sel[0], sel[1]) } : null;
  return (
    <div>
      <div className="ins-cards">
        {toughest && <button type="button" className="ins-card" onClick={() => setSel([toughest.clubId, toughest.clubId])}><span className="lbl">Toughest schedule</span><b>{toughest.name}</b><span>Teams average {colAvg(toughest.clubId).toFixed(1)} wins with it</span></button>}
        {easiest && <button type="button" className="ins-card" onClick={() => setSel([easiest.clubId, easiest.clubId])}><span className="lbl">Easiest schedule</span><b>{easiest.name}</b><span>Teams average {colAvg(easiest.clubId).toFixed(1)} wins with it</span></button>}
        {biggest && biggest.best > biggest.real && <button type="button" className="ins-card" onClick={() => { const b = teams.find((x) => wins(get(biggest.t.clubId, x.clubId)) === biggest.best)!; setSel([biggest.t.clubId, b.clubId]); }}><span className="lbl">Most hurt by the schedule</span><b>{biggest.t.name}</b><span>{biggest.real} wins played; up to {biggest.best} with another schedule</span></button>}
      </div>
      <div className="tbl ins-matrix-wrap">
        <table className="ins-matrix" style={{ "--n": teams.length } as React.CSSProperties} onMouseLeave={() => setHover(null)}>
          <caption className="sr">Each row team's record with each column team's schedule</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr">Team</span></th>
              {teams.map((t, c) => <th key={t.clubId} scope="col" className={hover?.c === c ? "hl" : undefined} title={`${t.name}'s schedule`}><Chip p={t.person} size={24} /></th>)}
              <th scope="col" className="num rng">Range</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((row, r) => {
              const real = get(row.clubId, row.clubId);
              const s = swing.find((x) => x.t.clubId === row.clubId)!;
              return (
                <tr key={row.clubId}>
                  <th scope="row" className={hover?.r === r ? "hl" : undefined}><span className="ins-row"><Chip p={row.person} size={24} /><span>{row.name}</span></span></th>
                  {teams.map((col, c) => {
                    const x = get(row.clubId, col.clubId);
                    const d = wins(x) - wins(real);
                    const on = sel && sel[0] === row.clubId && sel[1] === col.clubId;
                    return (
                      <td key={col.clubId} className={[row.clubId === col.clubId ? "self real" : "", hover && (hover.r === r || hover.c === c) ? "hl" : "", on ? "on" : ""].join(" ").trim() || undefined}
                        style={{ background: d ? `color-mix(in srgb, ${d > 0 ? "var(--win)" : "var(--loss)"} ${Math.min(55, Math.abs(d) * 14)}%, transparent)` : undefined }}>
                        <button type="button" onMouseEnter={() => setHover({ r, c })} onFocus={() => setHover({ r, c })} onClick={() => setSel([row.clubId, col.clubId])} aria-label={`${row.name} with ${col.name}'s schedule: ${record(x.w, x.l, x.t)}`}>
                          {x.w}-{x.l}{x.t ? `-${x.t}` : ""}
                        </button>
                      </td>
                    );
                  })}
                  <td className="num muted rng">{s.worst}–{s.best}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tnote">Each row team&rsquo;s record had it played each column team&rsquo;s schedule; the outlined squares are the real records. Green: better than it really did; red: worse. Tap a square for the week-by-week.</p>
      {detail && (
        <section className="ins-detail" aria-live="polite">
          <header>
            <span className="ins-row"><Chip p={detail.a.person} /><b>{detail.a.name}</b></span>
            <span className="ins-vs">{record(detail.c.w, detail.c.l, detail.c.t)}</span>
            <span className="muted">{detail.a.clubId === detail.b.clubId ? "its real schedule" : `with ${detail.b.name}'s schedule`}</span>
            <button type="button" className="btn sm" onClick={() => setSel(null)}>Close</button>
          </header>
          <div className="tbl">
            <table style={{ "--tmin": "0px" } as React.CSSProperties}>
              <thead><tr><th className="num">Week</th><th>Against</th><th className="num">Score</th></tr></thead>
              <tbody>
                {detail.c.weeks.map((w) => (
                  <tr key={w.week}><td className="num">{w.week}</td><td>{w.foe}</td><td className={`num ${w.us > w.them ? "w" : w.us < w.them ? "l" : ""}`}>{pts(w.us)}–{pts(w.them)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Perfect lineups
// ---------------------------------------------------------------------------------------------------------------

export type PerfectTeam = {
  clubId: number;
  name: string;
  person: Person;
  asPlayed: { w: number; l: number; t: number };
  youPerfect: { w: number; l: number; t: number };
  allPerfect: { w: number; l: number; t: number };
  benchLost: number;
  costly: { week: number; opp: string; us: number; best: number; them: number }[];
};
type PMode = "asPlayed" | "youPerfect" | "allPerfect";

export function PerfectLineups({ teams }: { teams: PerfectTeam[] }) {
  const [mode, setMode] = useState<PMode>("youPerfect");
  const [open, setOpen] = useState<number | null>(null);
  const w = (r: { w: number; t: number }) => r.w + r.t / 2;
  const order = (m: PMode) => [...teams].sort((a, b) => w(b[m]) - w(a[m]) || b.benchLost - a.benchLost);
  const asPlayedRank = new Map(order("asPlayed").map((t, i) => [t.clubId, i + 1]));
  const rows = order(mode);
  return (
    <div>
      <div className="ins-controls">
        <Seg
          label="Standings"
          value={mode}
          onChange={setMode}
          options={[
            { id: "asPlayed", label: "As played" },
            { id: "youPerfect", label: "Each team perfect" },
            { id: "allPerfect", label: "Everyone perfect" },
          ]}
        />
      </div>
      <div className="tbl">
        <table style={{ "--tmin": "620px" } as React.CSSProperties}>
          <thead><tr><th className="num">#</th><th>Team</th><th className="num">Record</th><th className="num">Wins vs real</th><th className="num">Move</th><th className="num">Bench pts lost</th><th className="num">Games it cost</th></tr></thead>
          <tbody>
            {rows.map((t, i) => {
              const d = w(t[mode]) - w(t.asPlayed);
              const move = (asPlayedRank.get(t.clubId) ?? 0) - (i + 1);
              return [
                <tr key={t.clubId} className={open === t.clubId ? "sel" : undefined}>
                  <td className="rk">{i + 1}</td>
                  <td><button type="button" className="ins-row linkish" onClick={() => setOpen(open === t.clubId ? null : t.clubId)} aria-expanded={open === t.clubId}><Chip p={t.person} /><span>{t.name}</span></button></td>
                  <td className="num">{record(t[mode].w, t[mode].l, t[mode].t)}</td>
                  <td className={`num ${d > 0 ? "w" : d < 0 ? "l" : ""}`}>{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "0"}</td>
                  <td className={`num ${move > 0 ? "w" : move < 0 ? "l" : "muted"}`}>{move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : "—"}</td>
                  <td className="num">{pts(t.benchLost)}</td>
                  <td className="num">{t.costly.length || "—"}</td>
                </tr>,
                open === t.clubId ? (
                  <tr key={`${t.clubId}-x`} className="ins-sub">
                    <td colSpan={7}>
                      {t.costly.length ? (
                        <ul className="rules">
                          {t.costly.map((c) => (
                            <li key={c.week}><span><b>Week {c.week}</b> vs {c.opp}: lost {pts(c.us)}–{pts(c.them)}; the best lineup on the roster scored {pts(c.best)}.</span></li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted">No loss this season that a better lineup would have won.</p>
                      )}
                    </td>
                  </tr>
                ) : null,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="tnote">Best lineup: the most points a legal lineup could have scored from that week&rsquo;s roster. &ldquo;Each team perfect&rdquo; gives one team its best lineup against opponents as they played; &ldquo;Everyone perfect&rdquo; gives every team its best. Move: places up or down from the real standings. Tap a team for the games its lineup decisions cost.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Trades
// ---------------------------------------------------------------------------------------------------------------

export type TradeCard = {
  id: string;
  season: number;
  week: number | null;
  winner: number | null;
  margin: number;
  sides: { ownerId: number; team: string; person: Person; total: number; players: { id: number; name: string; pos: string | null; pts: number; starts: number }[] }[];
};

export function TradeReportCard({ trades, owners }: { trades: TradeCard[]; owners: Person[] }) {
  const [owner, setOwner] = useState<number | "">("");
  const [season, setSeason] = useState<number | "">("");
  const [sort, setSort] = useState<"new" | "lopsided">("new");
  const seasons = [...new Set(trades.map((t) => t.season))].sort((a, b) => b - a);
  const list = trades
    .filter((t) => (owner === "" || t.sides.some((s) => s.ownerId === owner)) && (season === "" || t.season === season))
    .sort((a, b) => (sort === "new" ? b.season - a.season || (b.week ?? 0) - (a.week ?? 0) : b.margin - a.margin));
  // Winner is an owner id: the side whose new players scored more.
  const rec = owner === "" ? null : list.reduce((r, t) => (t.winner === null ? { ...r, t: r.t + 1 } : t.winner === owner ? { ...r, w: r.w + 1 } : { ...r, l: r.l + 1 }), { w: 0, l: 0, t: 0 });
  return (
    <div>
      <div className="ins-controls">
        <label className="teampick"><span>Owner</span>
          <select value={owner} onChange={(e) => setOwner(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Everyone</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="teampick"><span>Season</span>
          <select value={season} onChange={(e) => setSeason(e.target.value ? Number(e.target.value) : "")}>
            <option value="">All</option>
            {seasons.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <Seg label="Sort" value={sort} onChange={setSort} options={[{ id: "new", label: "Newest" }, { id: "lopsided", label: "Most lopsided" }]} />
      </div>
      {rec && <p className="ins-sum">Trade record for {owners.find((o) => o.id === owner)?.name}: <b>{record(rec.w, rec.l, rec.t)}</b> (won = their side scored more after the trade)</p>}
      {list.length ? (
        <div className="grid" style={{ "--min": "min(100%, 420px)" } as React.CSSProperties}>
          {list.map((t) => (
            <article key={t.id} className="panel ins-trade">
              <header className="muted mono">{t.season}{t.week ? ` · week ${t.week}` : ""}{t.winner !== null ? ` · won by ${pts(t.margin)}` : " · even"}</header>
              <div className="ins-sides">
                {t.sides.map((s) => (
                  <div key={s.ownerId} className={t.winner === null ? "" : s.ownerId === t.winner ? "won" : "lost"}>
                    <span className="ins-row"><Chip p={s.person} /><span><b>{s.team}</b><small className="muted">{s.person.name} got</small></span></span>
                    <ul>
                      {s.players.map((p) => (
                        <li key={p.id}><a href={`/players/${p.id}`}>{p.name}</a> <span className="muted">{p.pos}</span><span className="num">{pts(p.pts)}</span></li>
                      ))}
                    </ul>
                    <p className="num ins-total">{pts(s.total)} <small className="muted">started pts after</small></p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">No trades for this choice.</p>
      )}
      <p className="tnote">Started points each side&rsquo;s new players scored for that team, from the trade to the end of that season. Trades are shown for seasons whose moves match ESPN&rsquo;s own counts.</p>
    </div>
  );
}
