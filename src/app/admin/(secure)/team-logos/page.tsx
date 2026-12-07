import { logoKeyOf, logoSrc } from "@/components/site/logo-src";
import { PageHead, Sec } from "@/components/site/ui";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { uploadedTeamLogos } from "@/lib/league-setup";
import { getLeague } from "@/lib/site/model";
import { removeTeamLogoAction, uploadTeamLogosAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team logos" };

type Row = { key: string; names: string[]; seasons: number[]; owners: string[]; current: boolean };

const span = (ys: number[]) => {
  const s = [...new Set(ys)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j++;
    out.push(j > i ? `${s[i]}–${String(s[j]).slice(2)}` : String(s[i]));
    i = j;
  }
  return out.join(", ");
};

/** Admin › Team logos: every team name in league history with its logo, and uploads for new ones. */
export default async function TeamLogosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAdmin();
  const owner = can(me.role, "site-look");
  const { ok, error } = await searchParams;
  const L = await getLeague();
  const up = uploadedTeamLogos();
  const cur = L.current?.year;
  const rows = new Map<string, Row>();
  for (const t of L.teams) {
    const key = logoKeyOf(t.name);
    if (!key) continue;
    const r = rows.get(key) ?? { key, names: [], seasons: [], owners: [], current: false };
    if (!r.names.includes(t.name)) r.names.push(t.name);
    r.seasons.push(t.season);
    const who = L.owner(t.ownerId)?.name ?? t.ownerName;
    if (who && !r.owners.includes(who)) r.owners.push(who);
    if (t.season === cur) r.current = true;
    rows.set(key, r);
  }
  const list = [...rows.values()].sort((a, b) => Number(b.current) - Number(a.current) || Math.max(...b.seasons) - Math.max(...a.seasons) || a.names[0]!.localeCompare(b.names[0]!));
  const count = list.filter((r) => up[r.key]).length;
  return (
    <>
      <PageHead
        kicker="Admin"
        title="Team logos"
        lede="Every team name in league history and the logo the site shows for it. Upload an SVG to give a team its own logo; past names get the INACTIVE band and muted colours on their own."
      />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 18 }}>{ok}</p>}
      {error && <p className="flash bad" role="alert" style={{ marginTop: 18 }}>{error}</p>}
      {!owner && <p className="flash" style={{ marginTop: 18 }}>Only an owner account can change team logos. You can look.</p>}
      <Sec title="Upload several at once" note={`${count} of ${list.length} teams have an uploaded logo.`}>
        <form action={uploadTeamLogosAction} className="stack">
          <p className="muted" style={{ margin: 0 }}>Name each file after its team, for example <code>Last Call.svg</code> or <code>lastcall.svg</code> (only letters and digits count). Files that match no team are skipped and listed. SVG only, under 200 KB each, with no scripts or links to other sites.</p>
          <input type="file" name="files" accept=".svg,image/svg+xml" multiple disabled={!owner} />
          <div><button className="btn primary" type="submit" disabled={!owner}>Upload logos</button></div>
        </form>
      </Sec>
      <Sec title="Teams" note="Current teams first, then by newest season.">
        <div className="tbl">
          <table style={{ "--tmin": "760px" } as React.CSSProperties}>
            <caption className="sr">Team logos</caption>
            <thead><tr><th scope="col">Logo</th><th scope="col">Team</th><th scope="col">Seasons</th><th scope="col">Owner</th><th scope="col">Change</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.key}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <td><img src={logoSrc(r.names[0]!, { inactive: !r.current })} width={48} height={48} alt="" loading="lazy" /></td>
                  <td><b>{r.names[0]}</b>{r.names.length > 1 && <><br /><small className="muted">also {r.names.slice(1).join(", ")}</small></>}<br /><small className="muted">{up[r.key] ? "Uploaded logo" : "Built-in"}</small></td>
                  <td>{span(r.seasons)}</td>
                  <td>{r.owners.join(", ")}</td>
                  <td>
                    <form action={uploadTeamLogosAction} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <input type="hidden" name="key" value={r.key} />
                      <input type="file" name="files" accept=".svg,image/svg+xml" disabled={!owner} aria-label={`Logo file for ${r.names[0]}`} style={{ maxWidth: 190 }} />
                      <button className="btn sm" type="submit" disabled={!owner}>Upload</button>
                    </form>
                    {up[r.key] && owner && (
                      <form action={removeTeamLogoAction} style={{ marginTop: 6 }}>
                        <input type="hidden" name="key" value={r.key} />
                        <button className="btn sm" type="submit">Remove</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sec>
    </>
  );
}
