import Link from "next/link";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/lib/auth/web";
import { asTier, listAwards, pointsLabel } from "@/lib/hardware";
import { getHardwareStyle } from "@/lib/settings";
import { TIER_LABEL, TIER_ORDER, type MarkState, type Step } from "@/components/hardware/hardware-art";
import { STYLES, isCompact } from "@/components/hardware/hardware-styles";
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { PageHead, Sec } from "@/components/site/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare hardware styles" };

/** One award per tier, the milestone steps and the four states, side by side in every style. */
export default async function StyleGallery() {
  await requireAdmin();
  const db = await getDb();
  const [awards, current] = await Promise.all([listAwards(db), getHardwareStyle(db)]);
  const sample = TIER_ORDER.map((t) => awards.find((a) => a.tier === t)).filter((a): a is NonNullable<typeof a> => !!a);
  const ladder = awards.find((a) => a.id === "career-wins");
  const stateAward = awards.find((a) => a.id === "the-champs-cup") ?? sample[0];
  const states: MarkState[] = ["earned", "locked", "paused", "retired"];
  return (
    <>
      <PageHead
        crumbs={[{ href: "/admin/hardware", label: "Hardware" }, { href: "/admin/hardware/styles", label: "Compare styles" }]}
        kicker="Admin"
        title="Compare hardware styles"
        lede="Every art style with one award from each tier, the bronze, silver and gold steps, and the earned, locked, paused and retired states. Points are shown here so you can judge the badges; guests see them only if you turn points on."
      >
        <p style={{ marginTop: 14 }}><Link className="btn" href="/admin/hardware">Choose a style</Link></p>
      </PageHead>
      {STYLES.map((s) => {
        const w = isCompact(s.key) ? 92 : 100;
        return (
          <Sec key={s.key} id={s.key} title={s.label} note={`${s.help}${s.key === current ? " · In use on the site now." : ""}${s.draft ? " · Draft." : ""}`}>
            <div className="shelf" style={{ "--w": `${w + 8}px` } as React.CSSProperties}>
              {sample.map((a) => (
                <figure key={a.id} className="hw">
                  <HardwareMark style={s.key} award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: pointsLabel(a.points) }} step={a.steps?.length ? "gold" : null} width={w} />
                  <figcaption><b>{TIER_LABEL[asTier(a.tier)]}</b><span>{a.name}</span></figcaption>
                </figure>
              ))}
            </div>
            <div className="cols c2" style={{ marginTop: 18 }}>
              {ladder && (
                <div>
                  <h3 className="subhead">Milestone steps</h3>
                  <div className="shelf" style={{ "--w": `${w}px` } as React.CSSProperties}>
                    {(["bronze", "silver", "gold"] as Step[]).map((st) => (
                      <figure key={st} className="hw">
                        <HardwareMark style={s.key} award={{ id: ladder.id, name: ladder.name, tier: asTier(ladder.tier), pts: pointsLabel(ladder.steps?.find((x) => x.step === st)?.points ?? 0) }} step={st} width={w - 10} animate={false} />
                        <figcaption><span>{st}</span></figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              )}
              {stateAward && (
                <div>
                  <h3 className="subhead">States</h3>
                  <div className="shelf" style={{ "--w": `${w}px` } as React.CSSProperties}>
                    {states.map((st) => (
                      <figure key={st} className="hw">
                        <HardwareMark style={s.key} award={{ id: stateAward.id, name: stateAward.name, tier: asTier(stateAward.tier), pts: pointsLabel(stateAward.points) }} state={st} width={w - 10} animate={false} />
                        <figcaption><span>{st}</span></figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Sec>
        );
      })}
    </>
  );
}
