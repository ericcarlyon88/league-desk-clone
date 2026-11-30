import { HardwareMark } from "@/components/hardware/HardwareMark";
import { TIER_LABEL, type HardwareStyle } from "@/components/hardware/hardware-art";
import { TableWrap, Td, Th } from "@/components/table";
import { getDb } from "@/db/client";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { asTier, heldState, listAwards, pointsLabel } from "@/lib/hardware";
import { getHardwareStyle, getShowHardwarePoints } from "@/lib/settings";
import { saveHardwareDisplayAction, setAwardStatusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hardware" };

const STYLES: { key: HardwareStyle; label: string; help: string }[] = [
  { key: "cards", label: "Chrome cards", help: "Trading cards. Best on trophy shelves and award pages." },
  { key: "rings", label: "Halo rings", help: "Championship rings. Best in tables and dense grids." },
];

export default async function HardwareAdmin({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const me = await requireAdmin();
  const { ok } = await searchParams;
  const db = await getDb();
  const [style, showPoints, list] = await Promise.all([getHardwareStyle(db), getShowHardwarePoints(db), listAwards(db)]);
  const edit = can(me.role, "edit-content");
  const sample = list.filter((a) => a.id === "the-champs-cup" || a.id === "the-sacko");

  return (
    <section className="space-y-8">
      <h1 className="font-display text-3xl font-bold uppercase">Hardware</h1>
      {ok && <p className="rounded border border-green-400/40 bg-green-500/10 px-3 py-2 text-sm">{ok}</p>}
      {!edit && <p className="text-sm text-white/60">Your role can see these settings but not change them.</p>}

      <form action={saveHardwareDisplayAction} className="space-y-6">
        <fieldset disabled={!edit} className="space-y-3">
          <legend className="font-display text-xl uppercase text-accent">Look for the whole site</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {STYLES.map((s) => (
              <label key={s.key} className="block cursor-pointer rounded-lg border border-white/15 p-4 has-[:checked]:border-accent has-[:checked]:bg-white/5">
                <span className="flex items-center gap-2">
                  <input type="radio" name="style" value={s.key} defaultChecked={style === s.key} />
                  <span className="font-display text-lg font-bold uppercase">{s.label}</span>
                </span>
                <span className="mt-1 block text-sm text-white/60">{s.help}</span>
                <span className="mt-3 flex flex-wrap gap-3">
                  {sample.map((a) => (
                    <HardwareMark
                      key={a.id}
                      style={s.key}
                      award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: pointsLabel(a.points) }}
                      width={s.key === "cards" ? 120 : 110}
                      animate={false}
                    />
                  ))}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={!edit} className="space-y-2">
          <legend className="font-display text-xl uppercase text-accent">Points for guests</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="showPoints" value="no" defaultChecked={!showPoints} /> Hidden: guests see the trophies but not their points or Hardware Scores
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="showPoints" value="yes" defaultChecked={showPoints} /> Shown: points and Hardware Scores are public
          </label>
        </fieldset>

        {edit && <button className="rounded bg-accent px-4 py-2 font-semibold text-ink">Save</button>}
      </form>

      <div className="space-y-3">
        <h2 className="font-display text-xl uppercase text-accent">Awards</h2>
        <p className="text-sm text-white/60">
          Disabled pauses an award: nobody earns a new one, and anyone who has it keeps it. Archived retires it from the
          catalog, and anyone who has it keeps it, marked retired. Earned trophies are never removed.
        </p>
        <TableWrap>
          <thead className="text-white/60">
            <tr>
              <Th>Award</Th>
              <Th>Tier</Th>
              <Th num>Points</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id} className="border-t border-white/10">
                <Td strong>
                  <span className="flex items-center gap-2">
                    <HardwareMark style="rings" award={{ id: a.id, name: a.name, tier: asTier(a.tier), pts: "" }} state={heldState(a.status)} width={36} animate={false} />
                    {a.name}
                  </span>
                </Td>
                <Td>{TIER_LABEL[asTier(a.tier)]}</Td>
                <Td num>{a.steps?.length ? a.steps.map((s) => pointsLabel(s.points)).join(" / ") : pointsLabel(a.points)}</Td>
                <Td>
                  {edit ? (
                    <form action={setAwardStatusAction} className="flex gap-1">
                      <input type="hidden" name="id" value={a.id} />
                      <select name="status" defaultValue={a.status} aria-label={`Status of ${a.name}`} className="rounded border border-white/20 bg-ink px-1">
                        <option value="enabled">enabled</option>
                        <option value="disabled">disabled</option>
                        <option value="archived">archived</option>
                      </select>
                      <button className="rounded border border-white/20 px-2 hover:border-accent">Set</button>
                    </form>
                  ) : (
                    a.status
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </div>
    </section>
  );
}
