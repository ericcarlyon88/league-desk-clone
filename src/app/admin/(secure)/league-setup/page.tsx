import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { jobs } from "@/db/schema";
import { headerLogo, league, leagueOverrides } from "@/config/league";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { currentSeason } from "@/lib/current-season";
import { seasonHealth } from "@/lib/data/health";
import { cookieSource, lastProbe, leagueOwners } from "@/lib/league-setup";
import { dateTimeLabel } from "@/lib/site/format";
import { PageHead, Sec } from "@/components/site/ui";
import { connectAction, recheckAction, saveDivisionsAction, saveLookAction, saveOwnersAction, startImportAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "League setup" };

type ImportResult = { verified?: boolean; status?: string; lineupCoverage?: string; problems?: string[]; moreProblems?: number; incompleteLineups?: number; counts?: { teams: number; matchups: number } };

const Done = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className={`tag ${ok ? "ok" : ""}`} style={{ marginLeft: 8, verticalAlign: "middle" }}>{children}</span>
);

/**
 * League setup: the walk-through for a fresh copy of the site (leagues/template.json), and the place to change the
 * league's names, look, divisions and owners later. Each step saves on its own.
 */
export default async function LeagueSetup({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAdmin();
  const owner = can(me.role, "site-look");
  const runJobs = can(me.role, "run-jobs");
  const { ok, error } = await searchParams;
  const db = await getDb();
  const cfg = league();
  const saved = leagueOverrides();
  const [probe, seasons, people, importJobs] = await Promise.all([
    lastProbe(db),
    seasonHealth(db),
    leagueOwners(db).then((list) => list.filter((o) => o.seasons.length > 0)), // a merged-away account has none left
    db.select().from(jobs).where(inArray(jobs.kind, ["import-season", "setup-finish"])).orderBy(desc(jobs.id)).limit(200),
  ]);
  const cookies = cookieSource();
  const connected = !!cfg.espnLeagueId;
  const thisYear = currentSeason();
  const espnSeasons = probe?.seasons.length ? probe.seasons : [];
  const firstOnEspn = espnSeasons[0] ?? cfg.firstSeason;
  const pending = importJobs.filter((j) => j.status === "queued" || j.status === "running");
  // The newest import job for each season, for the progress table.
  const bySeason = new Map<number, (typeof importJobs)[number]>();
  for (const j of importJobs) {
    const y = (j.payload as { season?: number } | null)?.season;
    if (j.kind === "import-season" && y && !bySeason.has(y)) bySeason.set(y, j);
  }
  const years = [...new Set([...bySeason.keys(), ...seasons.map((s) => s.year)])].sort((a, b) => b - a);
  const finish = importJobs.find((j) => j.kind === "setup-finish");
  const espnDivisions = probe?.divisions ?? [];
  const logo = headerLogo();
  const dis = !owner;

  return (
    <>
      {/* While an import runs, the page reloads itself every 15 seconds to show progress. */}
      {pending.length > 0 && <meta httpEquiv="refresh" content="15" />}
      <PageHead
        kicker="Admin"
        title="League setup"
        lede="Connect an ESPN league, bring in every season it has played, and make the site its own. Work down the steps; each one saves by itself, and you can come back to any of them later."
      />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 18 }}>{ok}</p>}
      {error && <p className="flash bad" role="alert" style={{ marginTop: 18 }}>{error}</p>}
      {!owner && <p className="flash" style={{ marginTop: 18 }}>Only an owner account can change these settings. You can look.</p>}

      <Sec id="connect" title={<>1. Connect to ESPN<Done ok={connected}>{connected ? "Connected" : "Not yet"}</Done></>} note="The league ID tells the site which league to read. A private league also needs two cookies from a browser that's signed in to ESPN.">
        {connected && probe && (
          <ul className="checks" style={{ marginBottom: 16 }}>
            <li className="ok"><span>ESPN league <b>{cfg.espnLeagueId}</b>{probe.name ? <>: &ldquo;{probe.name}&rdquo;</> : null}. {probe.teams} teams in {probe.season}. Seasons on ESPN: {espnSeasons.length ? `${espnSeasons[0]} to ${espnSeasons[espnSeasons.length - 1]} (${espnSeasons.length})` : "none listed"}. Checked {dateTimeLabel(new Date(probe.checkedAt))}.</span></li>
            <li className={cookies === "none" ? "warn" : "ok"}><span>{cookies === "saved" ? "Private-league cookies are saved on this site's server." : cookies === "environment" ? "Using the ESPN cookies set on the server (ESPN_S2 and ESPN_SWID)." : "No ESPN cookies saved. That's fine for a public league; a private league needs them."}</span></li>
          </ul>
        )}
        <form action={connectAction} className="stack" style={{ maxWidth: 560 }}>
          <label className="field">
            <span>ESPN league ID</span>
            <input type="text" name="leagueId" required defaultValue={cfg.espnLeagueId} inputMode="url" autoComplete="off" disabled={dis} />
            <small>Open your league on ESPN and look at the web address: the league ID is the number after <code>leagueId=</code>. You can paste the whole address here.</small>
          </label>
          <label className="field">
            <span>espn_s2 cookie (private leagues)</span>
            <input type="password" name="espnS2" autoComplete="off" disabled={dis} placeholder={cookies === "none" ? "" : "Saved. Leave empty to keep it."} />
          </label>
          <label className="field">
            <span>SWID cookie (private leagues)</span>
            <input type="password" name="swid" autoComplete="off" disabled={dis} placeholder={cookies === "none" ? "{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}" : "Saved. Leave empty to keep it."} />
          </label>
          <details className="panel" style={{ padding: "12px 16px" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>How to find the two cookies</summary>
            <ol style={{ marginTop: 10, paddingLeft: 22, display: "grid", gap: 6, listStyle: "decimal" }}>
              <li>On a computer, open <b>espn.com</b> in Chrome or Edge and sign in with the ESPN account that is a member of the league.</li>
              <li>Open the league once, so you know that account can see it.</li>
              <li>Press <b>F12</b> (or right-click the page and choose <b>Inspect</b>). A panel opens.</li>
              <li>At the top of that panel, click <b>Application</b>. If you can&rsquo;t see it, click <b>&raquo;</b> to find it. (In Firefox it&rsquo;s <b>Storage</b>; in Safari, turn on the Develop menu first.)</li>
              <li>On the left, open <b>Cookies</b> and click <b>https://www.espn.com</b>.</li>
              <li>Type <code>espn_s2</code> in the filter box. Double-click its <b>Value</b>, copy it (it&rsquo;s long) and paste it in the espn_s2 box above.</li>
              <li>Type <code>SWID</code> in the filter box and copy its value the same way, <b>including the curly braces</b> <code>{"{ }"}</code>. Paste it in the SWID box.</li>
            </ol>
            <p className="muted" style={{ marginTop: 10 }}>
              The cookies are kept on this site&rsquo;s server only. They&rsquo;re never shown again, and only the importer uses them. They stop working if that browser signs out of ESPN: if an import later says &ldquo;cookies missing or expired&rdquo;, come back and paste fresh ones. Don&rsquo;t paste them anywhere else.
            </p>
          </details>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="btn primary" type="submit" disabled={dis}>{connected ? "Save and check again" : "Connect and check"}</button>
          </div>
        </form>
        {connected && owner && (
          <form action={recheckAction} style={{ marginTop: 10 }}>
            <button className="btn sm" type="submit">Check ESPN again with the saved cookies</button>
          </form>
        )}
      </Sec>

      <Sec id="look" title={<>2. Name and look<Done ok={!!saved.leagueName}>{saved.leagueName ? "Saved" : "Not yet"}</Done></>} note="What the site calls itself and the league, the trophy's name and the logo. Colours have their own page.">
        <form action={saveLookAction} className="stack" style={{ maxWidth: 560 }} encType="multipart/form-data">
          <label className="field"><span>Site name</span><input type="text" name="siteName" required defaultValue={cfg.siteName} disabled={dis} /><small>Shown in the header and the browser tab, e.g. &ldquo;League Desk&rdquo;.</small></label>
          <label className="field"><span>League name</span><input type="text" name="leagueName" required defaultValue={cfg.leagueName} disabled={dis} />{probe?.name && probe.name !== cfg.leagueName && <small>ESPN calls it &ldquo;{probe.name}&rdquo;.</small>}</label>
          <label className="field"><span>Tagline</span><input type="text" name="tagline" defaultValue={cfg.tagline} disabled={dis} /><small>One line under the name in search results and link previews.</small></label>
          <label className="field"><span>League trophy name</span><input type="text" name="trophyName" required defaultValue={cfg.trophyName} disabled={dis} /><small>The championship trophy on the Trophy case and in the awards, e.g. &ldquo;The League Cup&rdquo;.</small></label>
          <p className="muted" style={{ margin: 0 }}>Colours: pick a theme or your own colours, with a live preview, in <Link href="/admin/theme">Admin › Colours</Link>.</p>
          <label className="field">
            <span>Header logo (optional)</span>
            <input type="file" name="logo" accept=".svg,image/svg+xml" disabled={dis} />
            <small>An SVG file, under 200 KB. Without one, the header shows the site and league names as text.{logo ? " A logo is in use now." : ""}</small>
          </label>
          {logo && saved.headerLogoSvg && <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name="removeLogo" disabled={dis} /> Remove the uploaded logo</label>}
          <div><button className="btn primary" type="submit" disabled={dis}>Save name and look</button></div>
        </form>
      </Sec>

      <Sec id="divisions" title={<>3. Divisions<Done ok={!!saved.divisionNames}>{saved.divisionNames ? "Saved" : "Not yet"}</Done></>} note="The site has a banner and a division trophy for two divisions, either side of the league trophy. Pick which ESPN divisions they are.">
        {connected && probe && espnDivisions.length === 0 ? (
          <p className="muted">ESPN shows no divisions for this league in {probe.season}, so the site won&rsquo;t show division banners or trophies. Nothing to set here.</p>
        ) : (
          <form action={saveDivisionsAction} className="stack" style={{ maxWidth: 560 }}>
            {(["east", "west"] as const).map((slot) => (
              <label key={slot} className="field">
                <span>{slot === "east" ? "Left-hand division" : "Right-hand division"}</span>
                {espnDivisions.length ? (
                  <select name={slot} defaultValue={espnDivisions.some((d) => d.name === cfg.divisionNames[slot]) ? cfg.divisionNames[slot] : espnDivisions[slot === "east" ? 0 : 1]?.name} disabled={dis}>
                    {espnDivisions.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                ) : (
                  <input type="text" name={slot} required defaultValue={cfg.divisionNames[slot]} disabled={dis} />
                )}
              </label>
            ))}
            {espnDivisions.length > 2 && <small className="muted">ESPN lists {espnDivisions.length} divisions. Only the two picked here get banners and trophies.</small>}
            {!connected && <small className="muted">Connect the league first to pick from ESPN&rsquo;s own division names.</small>}
            <div><button className="btn primary" type="submit" disabled={dis}>Save divisions</button></div>
          </form>
        )}
      </Sec>

      <Sec id="import" title={<>4. Import every season<Done ok={seasons.length > 0 && seasons.every((s) => s.verified) && pending.length === 0}>{pending.length ? "Running" : seasons.length ? `${seasons.filter((s) => s.verified).length}/${seasons.length} verified` : "Not yet"}</Done></>} note="Each season is read from ESPN and checked against ESPN's own totals: every team's wins, losses and points. A season that doesn't match stays off the site, and this table says what didn't match.">
        <form action={startImportAction} className="stack" style={{ maxWidth: 560 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <label className="field" style={{ width: 140 }}><span>First season</span><input type="number" name="from" min={2000} max={thisYear} required defaultValue={firstOnEspn} disabled={!runJobs || !connected} /></label>
            <label className="field" style={{ width: 140 }}><span>Last season</span><input type="number" name="to" min={2000} max={thisYear} required defaultValue={espnSeasons.length ? Math.min(thisYear, espnSeasons[espnSeasons.length - 1]!) : thisYear} disabled={!runJobs || !connected} /></label>
          </div>
          <small className="muted">{espnSeasons.length ? `ESPN has ${espnSeasons[0]} to ${espnSeasons[espnSeasons.length - 1]} for this league.` : "Connect the league first; the seasons ESPN has fill in here."} Running it again later is safe: a season that was verified stays as it is unless ESPN&rsquo;s new copy checks out too.</small>
          <div><button className="btn primary" type="submit" disabled={!runJobs || !connected || pending.length > 0}>{pending.length ? "Import running…" : seasons.length ? "Import again" : "Import every season"}</button></div>
        </form>
        {years.length > 0 && (
          <div className="tbl" style={{ marginTop: 18 }}>
            <table style={{ "--tmin": "640px" } as React.CSSProperties}>
              <caption className="sr">Seasons imported</caption>
              <thead><tr><th scope="col">Season</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
              <tbody>
                {years.map((y) => {
                  const h = seasons.find((s) => s.year === y);
                  // A job that finished before the season's last import (one run from the command line) no longer
                  // describes it.
                  const last = bySeason.get(y);
                  const j = last?.finishedAt && h?.importedAt && h.importedAt > last.finishedAt ? undefined : last;
                  const r = (j?.result ?? null) as ImportResult | null;
                  const running = j && (j.status === "queued" || j.status === "running");
                  return (
                    <tr key={y}>
                      <th scope="row">{y}</th>
                      <td>
                        {running ? <span className="tag">{j!.status === "running" ? "Importing…" : "Waiting"}</span>
                          : j?.status === "failed" ? <span className="tag bad">ESPN error</span>
                          : h?.verified ? <span className="tag ok">Verified</span>
                          : h ? <span className="tag bad">Didn&rsquo;t match ESPN</span>
                          : <span className="tag">Not imported</span>}
                      </td>
                      <td style={{ whiteSpace: "normal" }}>
                        {j?.status === "failed" && j.lastError ? j.lastError
                          : r?.problems?.length ? <>{r.problems.slice(0, 3).join("; ")}{(r.problems.length > 3 || r.moreProblems) ? ` … and ${r.problems.length - 3 + (r.moreProblems ?? 0)} more (Data health has them all)` : ""}</>
                          : h ? `${h.status.replace("_", " ")} · players: ${h.lineupCoverage ?? "none"}${h.incompleteLineups ? ` · ${h.incompleteLineups} incomplete lineups (scores still exact)` : ""}${h.statCorrections ? ` · ${h.statCorrections} ESPN stat correction${h.statCorrections === 1 ? "" : "s"} after the game (shown on the week)` : ""}`
                          : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {finish && (
          <p className="tnote">
            {finish.status === "done" ? "Finished: player names looked up and the award rules run." : finish.status === "failed" ? `The last step failed: ${finish.lastError ?? "see Data health"}.` : "After the last season: player names, then the award rules."}
          </p>
        )}
      </Sec>

      <Sec id="owners" title={<>5. Owners<Done ok={!!saved.ownerNames || !!saved.ownerMerges}>{saved.ownerNames || saved.ownerMerges ? "Saved" : people.length ? "Check names" : "After the import"}</Done></>} note="Owners come from ESPN. Fix how a name shows, and if one person had more than one ESPN account over the years, pick the account to keep under “Same person as” so their seasons and trophies count together.">
        {people.length === 0 ? (
          <p className="muted">The owners appear here once the first season is imported.</p>
        ) : (
          <form action={saveOwnersAction} className="stack">
            <div className="tbl">
              <table style={{ "--tmin": "720px" } as React.CSSProperties}>
                <caption className="sr">Owners</caption>
                <thead><tr><th scope="col">Show as</th><th scope="col">Seasons</th><th scope="col">Newest team</th><th scope="col">Same person as</th></tr></thead>
                <tbody>
                  {people.map((o) => (
                    <tr key={o.id}>
                      <td>
                        {o.espnMemberId ? (
                          <input type="text" name={`name:${o.espnMemberId}`} defaultValue={o.displayName} aria-label={`Name for ${o.displayName}`} disabled={dis} style={{ width: "100%" }} />
                        ) : o.displayName}
                      </td>
                      <td>{o.seasons.length ? `${o.seasons.length} (${o.seasons[0]}${o.seasons.length > 1 ? `–${o.seasons[o.seasons.length - 1]}` : ""})` : "—"}</td>
                      <td>{o.latestTeam ?? "—"}</td>
                      <td>
                        {o.espnMemberId && o.seasons.length > 0 ? (
                          <select name={`same:${o.espnMemberId}`} defaultValue="" aria-label={`${o.displayName} is the same person as`} disabled={dis}>
                            <option value="">—</option>
                            {people.filter((x) => x.id !== o.id && x.espnMemberId && x.seasons.length > 0).map((x) => <option key={x.id} value={x.espnMemberId!}>{x.displayName}</option>)}
                          </select>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small className="muted">A merge moves the account&rsquo;s seasons and trophies to the person picked; that account then drops off this list. To undo one, ask for the league file to be edited and run the import again.</small>
            <div><button className="btn primary" type="submit" disabled={dis}>Save owners</button></div>
          </form>
        )}
      </Sec>

      <Sec id="done" title="6. Check the site">
        <ul className="checks">
          <li className={seasons.some((s) => s.verified) ? "ok" : "warn"}><span>{seasons.some((s) => s.verified) ? <>Seasons are on the site. <Link href="/">Open the home page</Link> or <Link href="/league">League info</Link>.</> : "Nothing shows on the public pages until a season is verified."}</span></li>
          <li className={finish?.status === "done" ? "ok" : "warn"}><span>Trophies and banners come from the award rules, which run after the import. <Link href="/admin/hardware">Hardware</Link> has their state and the banner colours.</span></li>
          <li className="warn"><span>AI articles need an Anthropic API key on the server (ANTHROPIC_API_KEY). Without one, the site works and the article pages stay empty. <Link href="/admin/articles">Articles</Link> has the schedule.</span></li>
          <li className="warn"><span>The current season refreshes itself during the NFL season (before and after each set of games, and every Tuesday) with the same cookies, so keep them fresh.</span></li>
        </ul>
      </Sec>
    </>
  );
}
