import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { needsSetup, setupCode } from "@/lib/auth/setup";
import { setupAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up admin" };

const input = "mt-1 w-full rounded border border-white/20 bg-transparent px-3 py-2";

export default async function Setup({ searchParams }: { searchParams: Promise<{ error?: string; username?: string }> }) {
  if (!(await needsSetup(await getDb()))) redirect("/admin/login");
  setupCode(); // makes sure the code is printed in the server window
  const { error, username } = await searchParams;
  return (
    <section className="mx-auto max-w-sm space-y-6">
      <h1 className="font-display text-3xl font-bold uppercase">Create your admin account</h1>
      <p className="text-sm text-white/70">
        This is the first sign-in, so choose a username and password for the owner account. The setup code is shown in the window
        where the site is running (the one where you typed <code>npm run dev</code>).
      </p>
      {error && <p className="rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm">{error}</p>}
      <form action={setupAction} className="space-y-4">
        <label className="block text-sm">
          <span className="text-white/70">Setup code</span>
          <input name="code" required autoComplete="off" placeholder="ABCD-EFGH" className={`${input} uppercase tracking-widest`} />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Username</span>
          <input name="username" required autoComplete="username" defaultValue={username ?? ""} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Password ({MIN_PASSWORD_LENGTH} or more characters)</span>
          <input name="password" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Password again</span>
          <input name="confirm" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={input} />
        </label>
        <button className="w-full rounded bg-accent px-4 py-2 font-semibold text-ink">Create account and sign in</button>
      </form>
    </section>
  );
}
