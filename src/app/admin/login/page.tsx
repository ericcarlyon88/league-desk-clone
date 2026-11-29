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
    <section className="mx-auto max-w-sm space-y-6">
      <h1 className="font-display text-3xl font-bold uppercase">Admin sign-in</h1>
      {error && MESSAGES[error] && <p className="rounded border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm">{MESSAGES[error]}</p>}
      <form action={signInAction} className="space-y-4">
        <label className="block text-sm">
          <span className="text-white/70">Username</span>
          <input name="username" autoComplete="username" required className="mt-1 w-full rounded border border-white/20 bg-transparent px-3 py-2" />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="mt-1 w-full rounded border border-white/20 bg-transparent px-3 py-2" />
        </label>
        <button className="w-full rounded bg-accent px-4 py-2 font-semibold text-ink">Sign in</button>
      </form>
    </section>
  );
}
