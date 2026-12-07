import type { HardwareLook } from "@/lib/hardware/display";
import { pointsLabel } from "@/lib/hardware";

/** An award's points under its mark ("+100", "−40" in red), only when the site shows hardware points. */
export function HeldPoints({ look, points, suffix }: { look: HardwareLook; points: number; suffix?: string }) {
  if (!look.showPoints) return null;
  return <span className={points < 0 ? "pts neg" : "pts"}>{pointsLabel(points)}{suffix}</span>;
}
