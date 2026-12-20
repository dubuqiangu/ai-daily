import type { APIRoute } from "astro";
import { buildCanonical, normalizeBasePath, normalizeOrigin } from "@/lib/seo";

/**
 * robots.txt：允许抓取整站；有 SITE_URL 时附带 Sitemap 绝对地址，没有时只输出前两行。
 */
export const GET: APIRoute = ({ site }) => {
  const origin = normalizeOrigin(site);
  const basePath = normalizeBasePath(import.meta.env.BASE_URL);
  const lines = ["User-agent: *", "Allow: /"];
  const sitemapUrl = buildCanonical(origin, basePath, "/sitemap.xml");
  if (sitemapUrl) lines.push(`Sitemap: ${sitemapUrl}`);

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
