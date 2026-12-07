import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { getDb } from "@/db/client";
import { loadHoldings } from "@/lib/data/cached";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { reviewData } from "@/lib/hardware/review";
import { getLeague } from "@/lib/site/model";
import { ReviewFrame } from "./ReviewFrame";

export const metadata = { title: "Hardware review" };
export const dynamic = "force-dynamic";

/** The review tool's page (ui-designs/hardware-review/template.html), filled with the live list. */
const TEMPLATE = () => readFileSync(path.join(process.cwd(), "ui-designs", "hardware-review", "template.html"), "utf8");

export default async function HardwareReview() {
  const me = await requireAdmin();
  const db = await getDb();
  const [L, { holdings }] = await Promise.all([getLeague(), loadHoldings(db)]);
  const data = await reviewData(db, L, holdings, { canSave: can(me.role, "edit-content"), canChangePills: can(me.role, "site-look") });
  const safe = (s: string) => s.replace(/</g, "\\u003c");
  const html = TEMPLATE()
    .replace("/*__DATA__*/null", () => safe(JSON.stringify(data)))
    // The art renderers come from this page's own bundle (window.HW in ReviewFrame), so they always match the site.
    .replace("<script>/*__ART__*/</script>", () => "<script>window.HW = parent.HW;</script>");
  return (
    <>
      <p style={{ margin: "12px 0" }}>
        <Link href="/admin/hardware">← Hardware settings</Link>
        {!data.canSave && <span className="muted"> · Your role can look but not save.</span>}
      </p>
      <ReviewFrame html={html} />
    </>
  );
}
