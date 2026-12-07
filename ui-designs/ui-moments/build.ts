/**
 * Builds ui-designs/ui-moments/index.html: the "UI Moments" test template.
 *
 *   npx tsx ui-designs/ui-moments/build.ts
 *
 * Reads data.json (2026 numbers copied from the test site's own pages), proves the copied games add up to the
 * site's standings (W-L, PF, PA for every team) and stops if any number disagrees, then draws each team logo with
 * the site's own renderer and writes one self-contained HTML file from template.html.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderTeamLogo, TEAM_LOGO_CSS } from "../../src/components/site/team-logos";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "data.json"), "utf8"));

/** "1,693.75" -> 169375 (integer hundredths, never a float). */
const centi = (s: string) => {
  const m = /^(\d{1,3}(?:,\d{3})*|\d+)\.(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Not a points value: ${s}`);
  return Number(m[1]!.replace(/,/g, "")) * 100 + Number(m[2]);
};

type Game = { w: number; a: number; ap: number; b: number; bp: number; tb: "a" | "b" | null };
const games: Game[] = String(data.games).split(";").map((g) => {
  const [w, a, ap, b, bp] = g.split(",");
  const tb = ap!.endsWith("t") ? "a" : bp!.endsWith("t") ? "b" : null;
  return { w: Number(w), a: Number(a), ap: centi(ap!.replace(/t$/, "")), b: Number(b), bp: centi(bp!.replace(/t$/, "")), tb };
});

// Cross-check: the copied games must reproduce the site's standings exactly.
const problems: string[] = [];
const n = data.teams.length;
for (let w = 1; w <= data.throughWeek; w++) {
  const wk = games.filter((g) => g.w === w);
  const seen = new Set(wk.flatMap((g) => [g.a, g.b]));
  if (wk.length !== n / 2 || seen.size !== n) problems.push(`week ${w}: ${wk.length} games, ${seen.size} teams`);
}
data.teams.forEach((t: { team: string; wl: string; pf: string; pa: string }, i: number) => {
  let W = 0, L = 0, pf = 0, pa = 0;
  for (const g of games) {
    if (g.a !== i && g.b !== i) continue;
    const mine = g.a === i ? g.ap : g.bp, theirs = g.a === i ? g.bp : g.ap;
    pf += mine; pa += theirs;
    const won = mine > theirs || (mine === theirs && g.tb === (g.a === i ? "a" : "b"));
    if (won) W++; else L++;
  }
  if (`${W}-${L}` !== t.wl) problems.push(`${t.team}: W-L ${W}-${L}, site says ${t.wl}`);
  if (pf !== centi(t.pf)) problems.push(`${t.team}: PF ${pf}, site says ${t.pf}`);
  if (pa !== centi(t.pa)) problems.push(`${t.team}: PA ${pa}, site says ${t.pa}`);
});
if (problems.length) {
  console.error("Data check FAILED, nothing written:\n  " + problems.join("\n  "));
  process.exit(1);
}

const logos: Record<string, string> = {};
for (const t of data.teams) logos[t.logo] = renderTeamLogo(t.team, { uid: `m${t.logo}` });

const payload = {
  ...data,
  games: games.map((g) => [g.w, g.a, g.ap, g.b, g.bp, g.tb]),
};
const json = JSON.stringify(payload).replace(/</g, "\\u003c");
const html = readFileSync(join(here, "template.html"), "utf8")
  .replace("/*__DATA__*/null", json)
  .replace("/*__LOGOS__*/null", JSON.stringify(logos).replace(/</g, "\\u003c"))
  .replace("/*__LOGO_CSS__*/", TEAM_LOGO_CSS);
writeFileSync(join(here, "index.html"), html);
console.log(`Data check passed: ${games.length} games, ${n} teams match the site's W-L, PF and PA. Wrote index.html (${Math.round(html.length / 1024)} KB).`);
