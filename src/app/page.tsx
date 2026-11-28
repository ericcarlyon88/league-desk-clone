import { count } from "drizzle-orm";
import { league } from "@/config/league";
import { getDb } from "@/db/client";
import { seasons } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function Home() {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(seasons);
  return (
    <section className="space-y-4">
      <h1 className="font-display text-4xl font-bold uppercase">{league().leagueName}</h1>
      <p className="font-serif text-lg text-white/80">
        The new {league().siteName} is being built. Seasons on file: {row?.n ?? 0}.
      </p>
    </section>
  );
}
