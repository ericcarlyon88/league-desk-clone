import { renderTeamLogo, TEAM_LOGO_CSS } from "@/components/site/team-logos";

/**
 * One team logo as an SVG file: /logos/<key>.svg. ?i=1 marks a past (inactive) name; ?a=1 animates it (the motion
 * stops for reduced-motion visitors); ?n= gives the team name for a monogram when there's no designed logo.
 * Cached hard: the drawing for a key never changes within a release.
 */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key.replace(/\.svg$/, "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
  const q = new URL(req.url).searchParams;
  const name = (q.get("n") ?? "").slice(0, 60) || key;
  const inactive = q.get("i") === "1";
  const live = q.get("a") === "1";
  let svg = renderTeamLogo(name, { uid: `${key}${inactive ? "i" : ""}`, inactive });
  // Its own stylesheet, so the file animates anywhere it's shown (an <img> runs an SVG's own CSS).
  svg = svg.replace('class="tl', `class="tl${live ? " tl-live" : ""}`).replace("</defs>", `</defs><style>${TEAM_LOGO_CSS}</style>`);
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
