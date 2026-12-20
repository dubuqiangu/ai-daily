import type { APIRoute } from "astro";
import { dailyDates, loadDailyMarkdown } from "@/lib/daily-docs";
import { parseDailyDocument, type DailyDocument, type DailyEntry } from "@/lib/daily-document";
import { feed } from "@/lib/data";
import { decodeHtmlEntities } from "@/lib/format";
import { buildRssXml, rssPubDate, type RssItem } from "@/lib/rss";
import { buildCanonical, clampText, normalizeBasePath, normalizeOrigin } from "@/lib/seo";
import { SITE_DESCRIPTION } from "@/lib/site";
import { withBase } from "@/lib/url";

/** RSS 只保留最近 30 期日报 */
const MAX_RSS_ISSUES = 30;
const RSS_DESCRIPTION_MAX_LENGTH = 300;
const CHANNEL_DESCRIPTION = SITE_DESCRIPTION;

/** 先还原日报 Markdown 里残留的 HTML 实体（&amp; 等），再压空白；随后 escapeXml 负责 XML 转义 */
function cleanText(value: string): string {
  return decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
}

function dedupeEntriesByUrl(entries: DailyEntry[]): DailyEntry[] {
  const seen = new Set<string>();
  const unique: DailyEntry[] = [];
  for (const entry of entries) {
    if (seen.has(entry.url)) continue;
    seen.add(entry.url);
    unique.push(entry);
  }
  return unique;
}

/**
 * 单期日报的 RSS 描述：今日概要优先；
 * 没有概要时用「统计行：标题（来源：X）；标题（来源：Y）…」，截到 ~300 字。
 */
function buildIssueDescription(doc: DailyDocument): string {
  if (doc.overview) {
    const overview = cleanText(doc.overview);
    if (overview) return clampText(overview, RSS_DESCRIPTION_MAX_LENGTH);
  }

  const allEntries = [...doc.highlights, ...doc.sections.flatMap((section) => section.entries)];
  const titles = dedupeEntriesByUrl(allEntries).map((entry) =>
    entry.sourceName ? `${entry.title}（来源：${entry.sourceName}）` : entry.title,
  );
  const parts: string[] = [];
  if (doc.statsLine) parts.push(cleanText(doc.statsLine));
  if (titles.length > 0) parts.push(titles.join("；"));
  const combined = cleanText(parts.join("："));
  return clampText(combined || `AI 日报 · ${doc.date}`, RSS_DESCRIPTION_MAX_LENGTH);
}

export const GET: APIRoute = async ({ site }) => {
  const origin = normalizeOrigin(site);
  const basePath = normalizeBasePath(import.meta.env.BASE_URL);
  const dates = dailyDates.slice(0, MAX_RSS_ISSUES);

  const items: RssItem[] = [];
  for (const date of dates) {
    const markdown = await loadDailyMarkdown(date);
    if (!markdown) continue;
    const doc = parseDailyDocument(date, markdown);
    const absoluteLink = buildCanonical(origin, basePath, `/daily/${date}/`);
    const link = absoluteLink ?? withBase(`/daily/${date}/`);
    items.push({
      title: `AI 日报 · ${date}`,
      link,
      guid: link,
      pubDate: rssPubDate(date, feed.generatedAt),
      description: buildIssueDescription(doc),
    });
  }

  const latestDate = dates[0];
  const channelLink = buildCanonical(origin, basePath, "/") ?? withBase("/");
  const selfUrl = buildCanonical(origin, basePath, "/rss.xml") ?? withBase("/rss.xml");
  const lastBuildDate = latestDate ? rssPubDate(latestDate, feed.generatedAt) : rssPubDate("", feed.generatedAt);

  const xml = buildRssXml(
    {
      title: "AI 日报",
      link: channelLink,
      description: CHANNEL_DESCRIPTION,
      language: "zh-CN",
      lastBuildDate,
      selfUrl,
    },
    items,
  );

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
};
