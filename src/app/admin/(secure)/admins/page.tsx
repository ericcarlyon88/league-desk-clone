import { Fragment } from "react";
import { getDb } from "@/db/client";
import { listAdmins } from "@/lib/auth/accounts";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { PageHead, Sec } from "@/components/site/ui";
import { changeOwnPasswordAction, createAdminAction, setDisabledAction, setRoleAction } from "./actions";

export const metadata = { title: "Admins" };

const ROLE_HELP = {
  owner: "Everything, including admin accounts and backups.",
  editor: "Articles, schedules, awards and data corrections.",
  viewer: "Can look at the admin pages but change nothing.",
};

export default async function Admins({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAdmin();
  const { ok, error } = await searchParams;
  const admins = await listAdmins(await getDb(), me);
  const manage = can(me.role, "manage-users");
  return (
    <>
      <PageHead kicker="Admin" title="Admins" lede="Who can sign in to the admin pages, and what each can do. The public site has no logins." />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 16 }}>{ok}</p>}
      {error && <p className="flash bad" role="alert" style={{ marginTop: 16 }}>{error}</p>}

      <Sec title="Accounts">
        <div className="tbl">
          <table style={{ "--tmin": manage ? "640px" : "420px" } as React.CSSProperties}>
            <thead><tr><th>Username</th><th>Role</th><th>Status</th>{manage && <th>Change</th>}</tr></thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.username}</b>{a.id === me.id ? <span className="muted"> (you)</span> : ""}</td>
                  <td><span className="tag">{a.role}</span></td>
                  <td>{a.disabledAt ? <span className="tag bad">Disabled</span> : <span className="tag ok">Active</span>}</td>
                  {manage && (
                    <td>
                      <div className="form-row" style={{ gap: 8 }}>
                        <form action={setRoleAction} style={{ display: "flex", gap: 6 }}>
                          <input type="hidden" name="id" value={a.id} />
                          <select name="role" defaultValue={a.role} aria-label={`Role for ${a.username}`}>
                            <option value="owner">Owner</option>
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button className="btn sm" type="submit">Set role</button>
                        </form>
                        <form action={setDisabledAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="disable" value={a.disabledAt ? "0" : "1"} />
                          <button className={a.disabledAt ? "btn sm" : "btn sm danger"} type="submit">{a.disabledAt ? "Enable" : "Disable"}</button>
                        </form>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="facts" style={{ marginTop: 14 }}>
          {Object.entries(ROLE_HELP).map(([r, help]) => (<Fragment key={r}><dt>{r}</dt><dd>{help}</dd></Fragment>))}
        </dl>
      </Sec>

      <div className="cols c2">
        {manage && (
          <Sec title="Add an admin">
            <form action={createAdminAction} className="stack" style={{ maxWidth: 420 }}>
              <label className="field"><span>Username</span><input type="text" name="username" required autoComplete="off" /></label>
              <label className="field"><span>Temporary password</span><input type="password" name="password" required autoComplete="new-password" /><small>At least 12 characters. They change it after signing in.</small></label>
              <label className="field"><span>Role</span>
                <select name="role" defaultValue="editor">
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                  <option value="owner">Owner</option>
                </select>
              </label>
              <p><button className="btn primary" type="submit">Add admin</button></p>
            </form>
          </Sec>
        )}
        <Sec title="Change your password">
          <form action={changeOwnPasswordAction} className="stack" style={{ maxWidth: 420 }}>
            <label className="field"><span>Current password</span><input type="password" name="current" required autoComplete="current-password" /></label>
            <label className="field"><span>New password</span><input type="password" name="new" required autoComplete="new-password" /><small>At least 12 characters.</small></label>
            <p><button className="btn" type="submit">Change password</button></p>
          </form>
        </Sec>
      </div>
    </>
  );
}
