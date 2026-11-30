import { requireAdmin } from "@/lib/auth/web";
import { signOutAction } from "../login/actions";

export const dynamic = "force-dynamic";

/** Every page under /admin except sign-in needs a signed-in admin. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/10 pb-3 text-sm">
        <a href="/admin" className="hover:text-accent">Admin home</a>
        <a href="/admin/health" className="hover:text-accent">Data health</a>
        <a href="/admin/hardware" className="hover:text-accent">Hardware</a>
        <a href="/admin/admins" className="hover:text-accent">Admins</a>
        <a href="/admin/audit" className="hover:text-accent">Audit log</a>
        <span className="ml-auto text-white/60">
          {me.username} · {me.role}
        </span>
        <form action={signOutAction}>
          <button className="text-white/70 hover:text-accent">Sign out</button>
        </form>
      </div>
      {children}
    </div>
  );
}
