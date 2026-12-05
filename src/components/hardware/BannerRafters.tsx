/** A row of champion banners hung side by side, wrapping to the width there is; on phones one row that swipes sideways. */
import { BannerMark } from "./BannerMark";
import type { BannerData } from "./division-banner";

export function BannerRafters({ banners, width = 150 }: { banners: { key: string; banner: BannerData }[]; width?: number }) {
  return (
    <div className="rafters" role="region" aria-label="Banners" tabIndex={0} style={{ "--bw": `${width}px` } as React.CSSProperties}>
      {banners.map((b) => (
        <BannerMark key={b.key} banner={b.banner} width={width} />
      ))}
    </div>
  );
}

export default BannerRafters;
