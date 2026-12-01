"use client";
/**
 * <HardwareMark>: one award, drawn as a C2 Chrome card or a D2 Halo ring.
 *
 * The art comes from hardware-art.ts (the same code that writes the exported files). This component adds what a
 * still file can't: a 3D tilt and a glare that follow the pointer, and respect for the visitor's reduced-motion
 * setting. Only earned marks move; locked, paused and retired marks are still.
 *
 *   <HardwareMark style={hardwareStyle} award={{ id, name, tier, pts }} step="gold" state="earned" width={160} />
 */
import { useEffect, useId, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { renderStyled, viewBoxOf } from "./hardware-styles";
import { useFounder } from "./founder-context";
import { BannerMark } from "./BannerMark";
import { BANNER_AWARDS, type BannerData } from "./division-banner";
import {
  type HardwareStyle,
  type MarkState,
  type Step,
  type TierKey,
} from "./hardware-art";

export interface HardwareMarkProps {
  style: HardwareStyle;
  award: { id: string; name: string; tier: TierKey; pts: string };
  step?: Step | null;
  state?: MarkState;
  /** Rendered width in px. Cards are 110:152, rings are square. */
  width: number;
  /** Ambient motion and tilt. Default true; reduced-motion visitors always get still art. */
  animate?: boolean;
  /** Banner awards: the season's banner. Without it, the award's stand-in banner is drawn. */
  banner?: BannerData | null;
  className?: string;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function HardwareMark(props: HardwareMarkProps) {
  const founder = useFounder();
  const kind = BANNER_AWARDS[props.award.id];
  // Champion and division banners have their own art, whatever the chosen style; same height as a card would be.
  if (kind) {
    const vb = viewBoxOf(props.style);
    const h = Math.round((props.width * vb[3]) / vb[2]);
    const banner = props.banner ?? { kind: kind.kind, division: kind.division, league: founder?.league ?? "" };
    return <BannerMark banner={banner} width={Math.round((h * 200) / 350)} animate={props.animate} className={props.className} />;
  }
  return <StyledMark {...props} />;
}

function StyledMark({ style, award, step = null, state = "earned", width, animate = true, className }: HardwareMarkProps) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const reduced = usePrefersReducedMotion();
  const motion = animate && !reduced && state === "earned";
  const founder = useFounder();
  const vb = viewBoxOf(style);
  const height = Math.round((width * vb[3]) / vb[2]);

  const svg = useMemo(
    () =>
      renderStyled(style, {
        awardId: award.id,
        tier: award.tier,
        name: award.name,
        pts: award.pts,
        step,
        state,
        animate: motion,
        uid,
        small: style === "rings" && width < 56,
        bandText: width >= 120,
        founder: award.tier === "founder" ? (founder ?? undefined) : undefined,
      }),
    [style, award.id, award.tier, award.name, award.pts, step, state, motion, uid, width, founder],
  );

  // Pointer tilt: cards and rings wider than 80 px, earned only.
  const canTilt = motion && width >= 80;
  const [tilt, setTilt] = useState<{ x: number; y: number } | null>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!canTilt || e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };
  const x = tilt?.x ?? 0.5;
  const y = tilt?.y ?? 0.5;
  const outer: CSSProperties = {
    position: "relative",
    width,
    height,
    display: "inline-block",
    lineHeight: 0,
    transform: tilt
      ? `perspective(700px) rotateX(${((0.5 - y) * (style === "cards" ? 16 : 12)).toFixed(2)}deg) rotateY(${((x - 0.5) * (style === "cards" ? 18 : 12)).toFixed(2)}deg) scale(1.04)`
      : "perspective(700px) rotateX(0deg) rotateY(0deg) scale(1)",
    transition: tilt ? "transform 80ms linear" : "transform 450ms ease-out",
    willChange: canTilt ? "transform" : undefined,
  };
  const glare: CSSProperties = {
    position: "absolute",
    inset: style === "rings" ? "4% 4% 6% 4%" : "3% 4% 5% 4%",
    borderRadius: style === "rings" ? "50%" : "7px",
    pointerEvents: "none",
    mixBlendMode: "overlay",
    opacity: tilt ? 0.9 : 0,
    transition: "opacity 250ms",
    background: `radial-gradient(circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, rgba(255,255,255,0.6), rgba(255,255,255,0) 55%)`,
  };

  return (
    <div className={className ? `hardware-mark ${className}` : "hardware-mark"} style={outer} onPointerMove={onMove} onPointerLeave={() => setTilt(null)}>
      {/* The SVG string is built from our own data only (award fields are escaped), never from user HTML. */}
      <div style={{ width: "100%", height: "100%" }} dangerouslySetInnerHTML={{ __html: svg }} />
      <div aria-hidden style={glare} />
    </div>
  );
}

export default HardwareMark;
