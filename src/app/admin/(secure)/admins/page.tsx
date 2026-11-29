import { getDb } from "@/db/client";
import { listAdmins } from "@/lib/auth/accounts";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { Td, Th, TableWrap } from "@/components/table";
import { changeOwnPasswordAction, createAdminAction, setDisabledAction, setRoleAction } from "./actions";

export const metadata = { title: "Admins" };

const input = "mt-1 w-full rounded border border-white/20 bg-transparent px-3 py-2";
const ROLE_HELP = {
  owner: "everything, including admin accounts and backups",
  editor: "articles, schedules, awards and data corrections",
  viewer: "can look at the admin pages but change nothing",
};

export default async function Admins({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAdmin();
  const { ok, error } = await searchParams;
  const admins = await listAdmins(await getDb(), me);
  const manage = can(me.role, "manage-users");
  return (
    <section className="space-y-8">
      <h1 className="font-display text-3xl font-bold uppercase">Admins</h1>
      {ok && <p className="rounded border border-green-400/40 bg-green-500/10 px-3 py-2 text-sm">{ok}</p>}
      {error && <p className="rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm">{error}</p>}

      <TableWrap>
        <thead className="text-white/60">
          <tr>
            <Th>Username</Th>
            <Th>Role</Th>
            <Th>Status</Th>
            {manage && <Th>Change</Th>}
          </tr>
        </thead>
        <tbody>
          {admins.map((a) => (
            <tr key={a.id} className="border-t border-white/10">
              <Td strong>{a.username}{a.id === me.id ? " (you)" : ""}</Td>
              <Td>{a.role}</Td>
              <Td>{a.disabledAt ? "Disabled" : "Active"}</Td>
              {manage && (
                <Td>
                  <div className="flex gap-3">
                    <form action={setRoleAction} className="flex gap-1">
                      <input type="hidden" name="id" value={a.id} />
                      <select name="role" defaultValue={a.role} className="rounded border border-white/20 bg-ink px-1">
                        <option value="owner">owner</option>
                        <option value="editor">editor</option>
                        <option value="viewer">viewer</option>
                      </select>
                      <button className="text-accent">Set</button>
                    </form>
                    <form action={setDisabledAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="disable" value={a.disabledAt ? "0" : "1"} />
                      <button className="text-white/70 hover:text-accent">{a.disabledAt ? "Enable" : "Disable"}</button>
                    </form>
                  </div>
                </Td>
              )}
            </tr>
          ))}
        </tbody>
      </TableWrap>

      <ul className="space-y-1 text-sm text-white/60">
        {Object.entries(ROLE_HELP).map(([r, help]) => (
          <li key={r}><span className="text-white">{r}</span>: {help}</li>
        ))}
      </ul>

      {manage && (
        <form action={createAdminAction} className="max-w-sm space-y-3">
          <h2 className="font-display text-xl uppercase text-accent">Add an admin</h2>
          <label className="block text-sm">Username<input name="username" required className={input} /></label>
          <label className="block text-sm">Password (12 or more characters)<input name="password" type="password" autoComplete="new-password" required className={input} /></label>
          <label className="block text-sm">
            Role
            <select name="role" defaultValue="editor" className={`${input} bg-ink`}>
              <option value="editor">editor</option>
              <option value="viewer">viewer</option>
              <option value="owner">owner</option>
            </select>
          </label>
          <button className="rounded bg-accent px-4 py-2 font-semibold text-ink">Add</button>
        </form>
      )}

      <form action={changeOwnPasswordAction} className="max-w-sm space-y-3">
        <h2 className="font-display text-xl uppercase text-accent">Change your password</h2>
        <label className="block text-sm">Current password<input name="current" type="password" autoComplete="current-password" required className={input} /></label>
        <label className="block text-sm">New password<input name="new" type="password" autoComplete="new-password" required className={input} /></label>
        <button className="rounded border border-white/30 px-4 py-2">Change password</button>
      </form>
    </section>
  );
}
