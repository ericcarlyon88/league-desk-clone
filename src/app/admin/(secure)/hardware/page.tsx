import { HardwareMark } from "@/components/hardware/HardwareMark";
import { TIER_LABEL, type HardwareStyle } from "@/components/hardware/hardware-art";
import { getDb } from "@/db/client";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { asTier, heldState, listAwards, pointsLabel } from "@/lib/hardware";
import { hardwareStatus } from "@/lib/hardware/engine";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { dateTimeLabel, pts } from "@/lib/site/format";
import { PageHead, Sec } from "@/components/site/ui";
import { runAwardRulesAction, saveArtStyleAction, saveGuestPointsAction, setAwardStatusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

const STYLES: { key: HardwareStyle; label: string; help: string }[] = [
  { key: "cards", label: "Chrome cards", help: "Trading cards. Best on trophy shelves and award pages. Default." },
  { key: "rings", label: "Halo rings", help: "Ring tops. Stay readable small, in tables and lists." },
];

export default async function HardwareAdmin({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const me = await requireAdmin();
  const { ok } = await searchParams;
  const db = await getDb();
  const [style, showPoints, list, status] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), listAwards(db), hardwareStatus(db)]);
  const edit = can(me.role, "edit-content");
  const look = can(me.role, "site-look");
  const sample = list.filter((a) => a.id === "the-champs-cup" || a.id === "the-sacko");
  const last = status.lastRun;
  const th = status.thresholds;

  return (
    <>
      <PageHead kicker="Admin" title="Hardware" lede="How awards look on the public site and which ones are active. Only owners change the art style; owners and editors change the rest; viewers can only look. Every change goes in the audit log." />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 16 }}>{ok}</p>}
      {!edit && <p className="flash" style={{ marginTop: 16 }}>Your role can see these settings but not change them.</p>}

      <Sec title="Award rules" note="Trophies are computed from verified seasons only. They run automatically after each Tuesday refresh.">
        <div className="cols c2">
          <div className="panel stack">
            <dl className="facts">
              <dt>Last run</dt><dd>{last ? `${dateTimeLabel(last.ranAt)} · ${last.inserted} added` : "Never"}</dd>
              <dt>Locked seasons</dt><dd>{status.locked.length ? `${status.locked[0]} to ${status.locked[status.locked.length - 1]} (${status.locked.length})` : "None yet"}</dd>
              <dt>Cross-check</dt><dd>{status.flagged.length ? <span className="l">{status.flagged.map((f) => `${f.season}: ${f.problem}`).join("; ")}</span> : <span className="w">Every finished season matches ESPN</span>}</dd>
            </dl>
            {edit && (
              <form action={runAwardRulesAction}>
                <button className="btn primary" type="submit">Recompute open season</button>
              </form>
            )}
            <p className="tnote">Recompute replaces the open season&rsquo;s provisional season and weekly trophies and adds any new career milestones. Locked seasons are never recomputed; earned trophies are never removed.</p>
          </div>
          <div className="panel">
            <h3 className="subhead" style={{ marginTop: 0 }}>Locked lines</h3>
            {th ? (
              <dl className="facts">
                <dt>Big Number</dt><dd>{pts(th.bigNumberCenti)}<br /><small className="muted">{th.method.bigNumber}</small></dd>
                <dt>Monster Game</dt><dd>{pts(th.monsterGameCenti)}<br /><small className="muted">{th.method.monsterGame}</small></dd>
                <dt>Career Points</dt><dd>{th.careerPoints.map(pts).join(" / ")}<br /><small className="muted">{th.method.careerPoints}</small></dd>
                <dt>Set</dt><dd>{dateTimeLabel(th.setAt)} · read-only</dd>
              </dl>
            ) : (
              <p className="muted">Set from league history on the first run, then never changed.</p>
            )}
          </div>
        </div>
      </Sec>

      <form action={saveArtStyleAction}>
        <Sec title="Art style" note={look ? "The whole site uses one. Visitors can't switch it." : "The whole site uses one. Only an owner can change it."}>
          <fieldset disabled={!look} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="sr">Art style</legend>
            <div className="radio-cards">
              {STYLES.map((s) => (
                <label key={s.key}>
                  <span className="top"><input type="radio" name="style" value={s.key} defaultChecked={style === s.key} /> {s.label}</span>
                  <span className="muted" style={{ fontSize: 14 }}>{s.help}</span>
                  <span style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                    {sample.map((a) => (
                      <HardwareMark key={a.id} style={s.key} award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: pointsLabel(a.points) }} width={s.key === "cards" ? 96 : 88} animate={false} />
                    ))}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {look && <p style={{ marginTop: 16 }}><button className="btn primary" type="submit">Save art style</button></p>}
        </Sec>
      </form>
      <form action={saveGuestPointsAction}>
        <Sec title="Points for guests" note="Award points and Hardware Scores. Trophies themselves are always public.">
          <fieldset disabled={!edit} style={{ border: 0, padding: 0, margin: 0 }} className="radio-cards">
            <legend className="sr">Points for guests</legend>
            <label><span className="top"><input type="radio" name="showPoints" value="no" defaultChecked={!showPoints} /> Hidden</span><span className="muted" style={{ fontSize: 14 }}>Guests see trophies but not points or Hardware Scores.</span></label>
            <label><span className="top"><input type="radio" name="showPoints" value="yes" defaultChecked={showPoints} /> Shown</span><span className="muted" style={{ fontSize: 14 }}>Points and Hardware Scores are public.</span></label>
          </fieldset>
          {edit && <p style={{ marginTop: 16 }}><button className="btn primary" type="submit">Save guest setting</button></p>}
        </Sec>
      </form>

      <Sec title="Award status" note="Disabled pauses an award: no new grants, and anyone who has it keeps it. Archived retires it from the catalog; anyone who has it keeps it, marked retired. Earned trophies are never removed.">
        <div className="tbl long" tabIndex={0} role="region" aria-label="Award status">
          <table style={{ "--tmin": "620px" } as React.CSSProperties}>
            <thead><tr><th>Award</th><th>Tier</th><th className="num">Points</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <HardwareMark style="rings" award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: "" }} state={heldState(a.status)} width={36} animate={false} />
                      <b style={{ font: "700 17px/1.1 var(--display)", textTransform: "uppercase" }}>{a.name}</b>
                    </span>
                  </td>
                  <td><span className="tag">{TIER_LABEL[asTier(a.tier)]}</span></td>
                  <td className="num">{a.steps?.length ? a.steps.map((s) => pointsLabel(s.points)).join(" / ") : pointsLabel(a.points)}</td>
                  <td>
                    {edit ? (
                      <form action={setAwardStatusAction} style={{ display: "flex", gap: 6 }}>
                        <input type="hidden" name="id" value={a.id} />
                        <select name="status" defaultValue={a.status} aria-label={`Status of ${a.name}`}>
                          <option value="enabled">Enabled</option>
                          <option value="disabled">Paused</option>
                          <option value="archived">Retired</option>
                        </select>
                        <button className="btn sm" type="submit">Set</button>
                      </form>
                    ) : (
                      <span className="tag">{a.status === "enabled" ? "Enabled" : a.status === "disabled" ? "Paused" : "Retired"}</span>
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
