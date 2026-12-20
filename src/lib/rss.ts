/**
 * RSS 2.0 XML 构建（纯函数，无 Astro 依赖）。
 * 每天一期日报输出一条 <item>；频道与条目的绝对地址由端点负责拼好，这里只做转义与排版。
 */
import { escapeXml } from "./xml";

export interface RssChannel {
  title: string;
  link: string;
  description: string;
  language?: string;
  /** RFC 822 时间串（toUTCString 结果） */
  lastBuildDate?: string;
  /** 频道自身的绝对地址（atom:link rel="self"） */
  selfUrl?: string;
}

export interface RssItem {
  title: string;
  link: string;
  /** 与 link 相同的永久地址，输出为 <guid isPermaLink="true"> */
  guid: string;
  /** RFC 822 时间串（toUTCString 结果） */
  pubDate: string;
  description: string;
}

const ISSUE_TIMEZONE = "+08:00";

/**
 * 日报期号日期转 RFC 822：按东八区当天 00:00 计算（如 2026-12-20 → Sat, 19 Dec 2026 16:00:00 GMT）。
 * 日期非法时回退到 fallbackIso（通常是 feed.generatedAt），再非法则回退到 Unix 纪元。
 */
export function rssPubDate(date: string, fallbackIso?: string | null): string {
  const issueTime = Date.parse(`${date}T00:00:00${ISSUE_TIMEZONE}`);
  if (!Number.isNaN(issueTime)) return new Date(issueTime).toUTCString();
  if (fallbackIso) {
    const fallbackTime = Date.parse(fallbackIso);
    if (!Number.isNaN(fallbackTime)) return new Date(fallbackTime).toUTCString();
  }
  return new Date(0).toUTCString();
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/** 生成完整 RSS 2.0 文档（带 atom:link 命名空间） */
export function buildRssXml(channel: RssChannel, items: RssItem[]): string {
  const lines: string[] = [
    XML_DECLARATION,
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(channel.title)}</title>`,
    `    <link>${escapeXml(channel.link)}</link>`,
    `    <description>${escapeXml(channel.description)}</description>`,
  ];
  if (channel.language) lines.push(`    <language>${escapeXml(channel.language)}</language>`);
  if (channel.lastBuildDate) lines.push(`    <lastBuildDate>${escapeXml(channel.lastBuildDate)}</lastBuildDate>`);
  if (channel.selfUrl) {
    lines.push(
      `    <atom:link href="${escapeXml(channel.selfUrl)}" rel="self" type="application/rss+xml" />`,
    );
  }
  for (const item of items) {
    lines.push(
      "    <item>",
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(item.link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>`,
      `      <pubDate>${escapeXml(item.pubDate)}</pubDate>`,
      `      <description>${escapeXml(item.description)}</description>`,
      "    </item>",
    );
  }
  lines.push("  </channel>", "</rss>", "");
  return lines.join("\n");
}
