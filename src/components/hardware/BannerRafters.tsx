/**
 * A row of champion banners hung side by side, wrapping to the width there is; on phones one row that swipes sideways.
 * Up to MOVING_MAX banners sway and shine; a longer row hangs still, since dozens of moving banners make phones stutter.
 */
import { BannerMark } from "./BannerMark";
import type { BannerData } from "./division-banner";

export const MOVING_MAX = 3;

export function BannerRafters({ banners, width = 150 }: { banners: { key: string; banner: BannerData }[]; width?: number }) {
  return (
    <div className="rafters" role="region" aria-label="Banners" tabIndex={0} style={{ "--bw": `${width}px` } as React.CSSProperties}>
      {banners.map((b) => (
        <BannerMark key={b.key} banner={b.banner} width={width} animate={banners.length <= MOVING_MAX} />
      ))}
    </div>
  );
}

export default BannerRafters;
