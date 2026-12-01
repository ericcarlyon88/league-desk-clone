import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appVersion } from "@/lib/version";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, version: appVersion(), db: process.env.DATABASE_URL ? "postgres" : "pglite" });
  } catch (err) {
    return Response.json({ ok: false, error: String(err) }, { status: 503 });
  }
}
