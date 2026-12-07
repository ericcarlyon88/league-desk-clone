import Link from "next/link";
import { league } from "@/config/league";
import { can } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/web";
import { savedTheme } from "@/lib/league-setup";
import { DEFAULT_THEME, PRESETS } from "@/lib/theme";
import { PageHead, Sec } from "@/components/site/ui";
import { resetThemeAction, saveThemeAction } from "./actions";
import { ThemeEditor } from "./ThemeEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Colours" };

/** Admin › Colours: the site's colour theme, with presets and a live preview. */
export default async function ThemePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireAdmin();
  const owner = can(me.role, "site-look");
  const { ok, error } = await searchParams;
  const saved = savedTheme();
  const cfg = league();
  // With nothing saved, start from the league file's colours on the built-in look.
  const initial = saved ?? { ...DEFAULT_THEME, page: cfg.colors.ink, text: cfg.colors.paper, accent: cfg.colors.accent, preset: cfg.colors.accent === DEFAULT_THEME.accent ? "gold" : undefined };
  const presetName = saved?.preset ? PRESETS.find((p) => p.key === saved.preset)?.label : undefined;
  return (
    <>
      <PageHead
        kicker="Admin"
        title="Colours"
        lede="The site's colours, for every visitor. Pick a theme to start from, adjust any of the five colours, and check the preview before you save. The rest of the palette (borders, raised boxes, hover colours) is worked out from these five."
      />
      {ok && <p className="flash ok" role="status" style={{ marginTop: 18 }}>{ok}</p>}
      {error && <p className="flash bad" role="alert" style={{ marginTop: 18 }}>{error}</p>}
      {!owner && <p className="flash" style={{ marginTop: 18 }}>Only an owner account can change the colours. You can look.</p>}
      <Sec title="Theme" note={saved ? `In use: ${presetName ?? "your own colours"}.` : "In use: the built-in colours."}>
        <form action={saveThemeAction} className="stack">
          <ThemeEditor initial={initial} disabled={!owner} leagueName={cfg.leagueName} siteName={cfg.siteName} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="btn primary" type="submit" disabled={!owner}>Save colours</button>
          </div>
        </form>
        {saved && owner && (
          <form action={resetThemeAction} style={{ marginTop: 10 }}>
            <button className="btn sm" type="submit">Go back to the built-in colours</button>
          </form>
        )}
      </Sec>
      <Sec title="Also on the site">
        <ul className="checks">
          <li className="ok"><span>Visitors can still switch to the light &ldquo;paper&rdquo; look with the sun button; it uses a darker shade of your accent so it stays readable.</span></li>
          <li className="ok"><span>Division banner colours and how trophies are drawn are under <Link href="/admin/hardware">Hardware</Link>.</span></li>
          <li className="ok"><span>The site and league names, trophy name and logo are in <Link href="/admin/league-setup#look">League setup</Link>.</span></li>
          <li className="ok"><span>Trophy tier colours (Dynasty gold, All-Pro green and the rest) and win/loss colours stay the same in every theme, so they always mean the same thing.</span></li>
        </ul>
      </Sec>
    </>
  );
}
