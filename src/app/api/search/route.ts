import { getLeague } from "@/lib/site/model";
import { getPlayers } from "@/lib/site/players";
import { search } from "@/lib/site/search";

export const dynamic = "force-dynamic";

/** Header search: ?q= → up to 8 players, owners, teams or seasons. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  const L = await getLeague();
  const hits = search(L, await getPlayers(L), q);
  return Response.json({ q, hits }, { headers: { "Cache-Control": "private, max-age=60" } });
}
