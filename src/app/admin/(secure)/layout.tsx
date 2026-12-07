import { requireAdmin } from "@/lib/auth/web";
import { AdminNav } from "@/components/site/client";
import { signOutAction } from "../login/actions";

export const dynamic = "force-dynamic";

const ITEMS = [
  { href: "/admin", label: "Admin home" },
  { href: "/admin/health", label: "Data health" },
  { href: "/admin/articles", label: "Articles" },
  { href: "/admin/hardware", label: "Hardware" },
  { href: "/admin/theme", label: "Colours" },
  { href: "/admin/team-logos", label: "Team logos" },
  { href: "/admin/admins", label: "Admins" },
  { href: "/admin/league-setup", label: "League setup" },
  { href: "/admin/audit", label: "Audit log" },
];

/** Every page under /admin except sign-in needs a signed-in admin. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  return (
    <>
      <nav className="adminnav" aria-label="Admin">
        <div className="wrap">
          <AdminNav items={ITEMS} />
          <span className="admin-me">
            {me.username} · {me.role}
            <form action={signOutAction}>
              <button className="btn sm" type="submit">Sign out</button>
            </form>
          </span>
        </div>
      </nav>
      <main id="main" className="wrap">{children}</main>
    </>
  );
}
