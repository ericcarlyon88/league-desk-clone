import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  // ROLLBACK TEST ONLY (release v0.1.1-rollback-test): always unhealthy, so the deploy must roll back. Never merge.
  return Response.json({ ok: false, error: "rollback test" }, { status: 503 });
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: process.env.DATABASE_URL ? "postgres" : "pglite" });
  } catch (err) {
    return Response.json({ ok: false, error: String(err) }, { status: 503 });
  }
}
