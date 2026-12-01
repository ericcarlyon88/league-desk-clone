"use client";
/** A champion banner (see division-banner.ts) at a given width. Sways and shines unless the visitor asks for less motion. */
import { useEffect, useId, useMemo, useState } from "react";
import { renderBanner, type BannerData } from "./division-banner";

export function BannerMark({ banner, width, animate = true, className }: { banner: BannerData; width: number; animate?: boolean; className?: string }) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const motion = animate && !reduced;
  const svg = useMemo(() => renderBanner(banner, { uid, motion }), [banner, uid, motion]);
  return (
    <div
      className={className ? `banner-mark ${className}` : "banner-mark"}
      style={{ width, height: Math.round((width * 350) / 200), lineHeight: 0 }}
      // Built from our own data only (every text is escaped), never from user HTML.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export default BannerMark;
