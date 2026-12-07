"use client";
/**
 * Locker Room art drawn in the browser from its short recipe (src/lib/hardware/lockers.ts). The server draws the same
 * SVG from the same recipe for the first paint, so the page looks exactly as before; only the recipe travels in the
 * page's data instead of a second copy of the drawing.
 */
import { useMemo } from "react";
import { renderBanner, type BannerData } from "./division-banner";
import type { MarkOptions } from "./hardware-art";
import { renderStyled } from "./hardware-styles";

export type BannerArt = { banner: BannerData; uid: string };

const Svg = ({ html, className }: { html: string; className?: string }) => <span className={className} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;

/** A still banner (no sway or shine), as the lockers have always drawn them. */
export function LockerBanner({ art }: { art: BannerArt }) {
  const html = useMemo(() => renderBanner(art.banner, { uid: art.uid, motion: false }), [art]);
  return <Svg html={html} />;
}

/** An award medal, the Locker Room's icon look. */
export function LockerMedal({ opts, className }: { opts: MarkOptions; className?: string }) {
  const html = useMemo(() => renderStyled("medals", opts), [opts]);
  return <Svg className={className} html={html} />;
}
