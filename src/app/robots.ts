import type { MetadataRoute } from "next";

/**
 * League Desk is for league members and their friends, with real names on it, so no page should show up in search
 * results. That is done by the `X-Robots-Tag: noindex` header in next.config.ts, which search engines only see on
 * pages they may fetch, so public pages stay crawlable here. Admin and API addresses are never fetched at all.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] } };
}
