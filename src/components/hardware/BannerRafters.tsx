/** A row of champion banners hung side by side, wrapping to the width there is (never sideways scrolling). */
import { BannerMark } from "./BannerMark";
import type { BannerData } from "./division-banner";

export function BannerRafters({ banners, width = 150 }: { banners: { key: string; banner: BannerData }[]; width?: number }) {
  return (
    <div className="rafters" style={{ "--bw": `${width}px` } as React.CSSProperties}>
      {banners.map((b) => (
        <BannerMark key={b.key} banner={b.banner} width={width} />
      ))}
    </div>
  );
}

export default BannerRafters;
