import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { needsSetup, setupCode } from "@/lib/auth/setup";
import { setupAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up admin" };

export default async function Setup({ searchParams }: { searchParams: Promise<{ error?: string; username?: string }> }) {
  if (!(await needsSetup(await getDb()))) redirect("/admin/login");
  setupCode(); // makes sure the code is printed in the server window
  const { error, username } = await searchParams;
  return (
    <main id="main" className="wrap" style={{ maxWidth: 480 }}>
      <header className="pagehead">
        <p className="kicker">First sign-in</p>
        <h1 style={{ fontSize: 40 }}>Create your admin account</h1>
        <p className="lede">
          Choose a username and password for the owner account. The setup code is shown in the window where the site is running (the one where you typed <code>npm run dev</code>).
        </p>
      </header>
      {error && <p id="form-error" className="flash bad" role="alert" style={{ marginTop: 18 }}>{error}</p>}
      <form action={setupAction} className="stack" style={{ marginTop: 22 }}>
        <label className="field"><span>Setup code</span><input type="text" name="code" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error" : undefined} required autoComplete="off" placeholder="ABCD-EFGH" style={{ textTransform: "uppercase", letterSpacing: "0.2em" }} /></label>
        <label className="field"><span>Username</span><input type="text" name="username" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error" : undefined} required autoComplete="username" defaultValue={username ?? ""} /></label>
        <label className="field"><span>Password</span><input type="password" name="password" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error pw-hint" : "pw-hint"} required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" /><small id="pw-hint">{MIN_PASSWORD_LENGTH} or more characters.</small></label>
        <label className="field"><span>Password again</span><input type="password" name="confirm" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error" : undefined} required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" /></label>
        <button className="btn primary" type="submit">Create account and sign in</button>
      </form>
    </main>
  );
}
