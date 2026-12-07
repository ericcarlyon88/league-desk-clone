import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { needsSetup } from "@/lib/auth/setup";
import { currentAdmin } from "@/lib/auth/web";
import { signInAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin sign-in" };

const MESSAGES: Record<string, string> = {
  wrong: "That username and password don't match.",
  locked: "Too many wrong tries. Wait 15 minutes, then try again.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await needsSetup(await getDb())) redirect("/admin/setup");
  if (await currentAdmin()) redirect("/admin");
  const { error } = await searchParams;
  return (
    <main id="main" className="wrap" style={{ maxWidth: 440 }}>
      <header className="pagehead">
        <p className="kicker">Admin</p>
        <h1 style={{ fontSize: 44 }}>Sign in</h1>
        <p className="lede">For league admins only. The public site needs no account.</p>
      </header>
      {error && MESSAGES[error] && <p id="form-error" className="flash bad" role="alert" style={{ marginTop: 18 }}>{MESSAGES[error]}</p>}
      <form action={signInAction} className="stack" style={{ marginTop: 22 }}>
        <label className="field"><span>Username</span><input type="text" name="username" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error" : undefined} autoComplete="username" required /></label>
        <label className="field"><span>Password</span><input type="password" name="password" aria-invalid={error ? true : undefined} aria-describedby={error ? "form-error" : undefined} autoComplete="current-password" required /></label>
        <button className="btn primary" type="submit">Sign in</button>
      </form>
    </main>
  );
}
