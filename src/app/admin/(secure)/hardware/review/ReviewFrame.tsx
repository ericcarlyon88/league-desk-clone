"use client";
/**
 * Hosts the hardware review tool in a same-origin frame, so its own styles stay apart from the admin's. The frame
 * reads the site's art renderers (window.HW), pill markup and pill styles, and the save action from this page
 * (window.HWLIVE).
 */
import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useRouter } from "next/navigation";
import { renderStyled } from "@/components/hardware/hardware-styles";
import { BANNER_AWARDS, championTier, renderBanner } from "@/components/hardware/division-banner";
import { TIER_LABEL, TIER_ORDER } from "@/components/hardware/hardware-art";
import { PillFace } from "@/components/hardware/emblems";
import type { PillLook } from "@/components/hardware/pill-looks";
import { saveReviewAction } from "./actions";

/** The site's CSS rules for player pills (.ld-*), plus the custom properties they use, for the frame. */
function pillCss(): string {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    for (const r of Array.from(list)) if (r.cssText.includes(".ld-") || r.cssText.includes("ld-coin")) rules.push(r.cssText);
  }
  const css = rules.join("\n");
  const root = getComputedStyle(document.documentElement);
  const vars = [...new Set(css.match(/var\(--[\w-]+/g)?.map((v) => v.slice(4)) ?? [])].filter((v) => !/^--m[t123]$/.test(v));
  return `:root{${vars.map((v) => `${v}:${root.getPropertyValue(v)}`).join(";")}}\n${css}`;
}

declare global {
  interface Window {
    HW?: unknown;
    HWLIVE?: unknown;
  }
}

export function ReviewFrame({ html }: { html: string }) {
  const router = useRouter();
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(1200);

  useEffect(() => {
    window.HW = { renderStyled, renderBanner, BANNER_AWARDS, championTier, TIER_ORDER, TIER_LABEL };
    window.HWLIVE = {
      save: (json: string) => saveReviewAction(json),
      reload: () => {
        router.refresh();
        setTimeout(() => location.reload(), 300);
      },
      css: pillCss,
      pill: (look: PillLook, emblem: string, metal: string, short: string, year: number | null, count: number | null) =>
        renderToStaticMarkup(
          <span className={`ld-pill ld-pill--${metal}`} style={{ cursor: "default" }}>
            <PillFace look={look} emblem={emblem} metal={metal} short={short} year={year} count={count} />
          </span>,
        ),
    };
    setReady(true);
    return () => {
      delete window.HW;
      delete window.HWLIVE;
    };
  }, [router]);

  // The frame grows with its page, so the admin page scrolls as one.
  useEffect(() => {
    if (!ready) return;
    const f = ref.current;
    if (!f) return;
    let ro: ResizeObserver | null = null;
    const hook = () => {
      const doc = f.contentDocument;
      if (!doc?.body) return;
      const fit = () => setHeight(Math.max(600, doc.documentElement.scrollHeight));
      ro?.disconnect();
      ro = new ResizeObserver(fit);
      ro.observe(doc.body);
      fit();
    };
    f.addEventListener("load", hook);
    hook();
    return () => {
      f.removeEventListener("load", hook);
      ro?.disconnect();
    };
  }, [ready]);

  if (!ready) return <p className="muted">Loading the review page…</p>;
  return <iframe ref={ref} title="Hardware review" srcDoc={html} style={{ width: "100%", height, border: 0, display: "block", background: "#0b0d12", borderRadius: 8 }} />;
}
