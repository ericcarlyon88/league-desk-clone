/** One locker's rafters, full list and the award art they use, fetched when a locker other than the first opens on /hardware. */
import { getDb } from "@/db/client";
import { loadHoldings } from "@/lib/data/cached";
import { buildLockers } from "@/lib/hardware/lockers";
import { getLeague } from "@/lib/site/model";
import { getBannerColors } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  const db = await getDb();
  const [L, { holdings }, bc] = await Promise.all([getLeague(), loadHoldings(db), getBannerColors(db)]);
  // Points stay private: only the banner art is returned.
  const built = buildLockers(L, holdings, false, bc);
  const locker = built.lockers.find((o) => o.id === id);
  if (!locker) return Response.json({ error: "not found" }, { status: 404 });
  const ids = new Set(locker.groups.flatMap((g) => g.items.map((x) => x.id)));
  const icons = Object.fromEntries(Object.entries(built.icons).filter(([k]) => ids.has(k)));
  return Response.json({ banners: locker.banners, groups: locker.groups, icons }, { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } });
}
