/** The URL of a team's logo image (small enough for client components; the drawings stay on the server). */
export const logoKeyOf = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

export function logoSrc(name: string, opts: { inactive?: boolean; animate?: boolean } = {}) {
  const q = new URLSearchParams();
  if (opts.inactive) q.set("i", "1");
  if (opts.animate) q.set("a", "1");
  q.set("n", name);
  return `/logos/${logoKeyOf(name) || "team"}.svg?${q}`;
}
