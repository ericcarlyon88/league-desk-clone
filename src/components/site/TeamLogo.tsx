/**
 * <TeamLogo>: a team's emblem as a cached image (/logos/<key>.svg). Past team names carry the INACTIVE sash; logos
 * 40px and up animate (still for reduced-motion visitors), smaller ones in lists stay still.
 */
import type { League } from "@/lib/site/model";
import { logoSrc } from "./logo-src";

export { logoSrc };

/** True when the name belongs to a team in the current season. */
export const isActiveTeamName = (L: League, name: string) => !!L.current && L.teamsOf(L.current.year).some((t) => t.name === name);

export function TeamLogo({ L, name, size = 32, animate, className }: { L: League; name: string; size?: number; animate?: boolean; className?: string }) {
  const inactive = !isActiveTeamName(L, name);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className ? `tlogo ${className}` : "tlogo"} src={logoSrc(name, { inactive, animate: animate ?? size >= 40 })} width={size} height={size} alt="" loading="lazy" decoding="async" style={{ "--s": `${size}px` } as React.CSSProperties} />
  );
}

/** The owner's latest team name (current if they have one). */
export function latestTeamName(L: League, ownerId: number | null | undefined): string | null {
  if (ownerId == null) return null;
  const t = [...L.teams].filter((x) => x.ownerId === ownerId).sort((a, b) => b.season - a.season)[0];
  return t?.name ?? null;
}
