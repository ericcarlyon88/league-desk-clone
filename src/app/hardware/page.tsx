import { HardwareMark } from "@/components/hardware/HardwareMark";
import { getDb } from "@/db/client";
import { asTier, listAwards, pointsLabel } from "@/lib/hardware";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

/** The public catalog: every award that isn't archived, in the admin's chosen look. */
export default async function Hardware() {
  const db = await getDb();
  const [style, showPoints, all] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), listAwards(db)]);
  const list = all.filter((a) => a.status !== "archived");
  const label = (n: number) => (showPoints ? pointsLabel(n) : "");
  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold uppercase">Hardware</h1>
        <p className="mt-2 max-w-prose text-white/70">
          Every trophy, honour and penalty in the league. Each one is worked out by code from verified ESPN results, and
          once earned it stays with the owner for good.
        </p>
      </div>
      <ul className={style === "cards" ? "grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4" : "grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-5"}>
        {list.map((a) => (
          <li key={a.id} className="flex flex-col items-center text-center">
            <HardwareMark
              style={style}
              award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: label(a.points) }}
              step={a.steps?.length ? "gold" : null}
              state={a.status === "disabled" ? "paused" : "earned"}
              width={style === "cards" ? 150 : 128}
            />
            <h2 className="mt-2 font-display text-lg font-bold uppercase leading-tight">{a.name}</h2>
            {showPoints && (
              <p className="text-sm text-accent">
                {a.steps?.length ? a.steps.map((s) => pointsLabel(s.points)).join(" / ") : pointsLabel(a.points)}
                {a.id === "landlord" ? " per rival" : ""}
              </p>
            )}
            <p className="mt-1 text-sm text-white/70">{a.description}</p>
            {a.status === "disabled" && <p className="mt-1 text-xs uppercase tracking-wide text-white/50">Paused</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
