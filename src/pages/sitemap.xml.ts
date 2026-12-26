import type { APIRoute } from "astro";
import { GROUPS, feed } from "@/lib/data";
import { dailyDates } from "@/lib/daily-docs";
import { buildCanonical, normalizeBasePath, normalizeOrigin, xmlDate } from "@/lib/seo";
import { buildSitemapXml, type SitemapUrl } from "@/lib/sitemap";
import { withBase } from "@/lib/url";

/**
 * 构建期 sitemap：首页、6 个分组、每日摘要聚合页、各期日报、来源状态、关于本站。
 * 只给数据驱动页（首页、分组、日报、来源状态）输出 lastmod；关于本站内容不随抓取变化，不输出 lastmod。
 * 搜索页已输出 noindex，不再列入 sitemap。
 * 有 SITE_URL 时输出绝对 URL；没有时退回站内相对路径（仍产出合法 XML，构建不失败）。
 */
export const GET: APIRoute = ({ site }) => {
  const origin = normalizeOrigin(site);
  const basePath = normalizeBasePath(import.meta.env.BASE_URL);
  const toLoc = (path: string) => buildCanonical(origin, basePath, path) ?? withBase(path);

  const feedLastmod = xmlDate(feed.generatedAt);
  const latestDailyDate = dailyDates[0];

  const urls: SitemapUrl[] = [
    { loc: toLoc("/"), lastmod: feedLastmod },
    ...GROUPS.map((group) => ({ loc: toLoc(`/group/${group.id}/`), lastmod: feedLastmod })),
    { loc: toLoc("/daily/"), lastmod: latestDailyDate ? xmlDate(latestDailyDate) : feedLastmod },
    ...dailyDates.map((date) => ({ loc: toLoc(`/daily/${date}/`), lastmod: xmlDate(date) })),
    { loc: toLoc("/sources/"), lastmod: feedLastmod },
    { loc: toLoc("/about/") },
  ];

  return new Response(buildSitemapXml(urls), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
