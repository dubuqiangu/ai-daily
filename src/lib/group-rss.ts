/**
 * 分组 RSS 纯函数（无 Astro 运行时依赖，tests/ 可直接 import）。
 * 每条分组 RSS 输出该分组条目按契约 v2 排序（heatScore 降序 → publishedAt 降序 → id）的前 30 条；
 * 频道与条目的绝对地址由端点传入 origin / basePath 拼好，无 origin 时退回带 base 的站内相对路径。
 */
import { byRankDesc } from "./data";
import { decodeHtmlEntities } from "./format";
import type { GroupMeta } from "./groups";
import { buildRssXml, type RssChannel, type RssItem } from "./rss";
import { buildCanonical, clampText, normalizeBasePath } from "./seo";
import type { FeedItem, GroupId, SourceInfo } from "./types";

/** 每个分组 RSS 最多保留的条目数 */
export const GROUP_RSS_MAX_ITEMS = 30;
/** 条目摘要最大长度（按码点计） */
export const GROUP_RSS_DESCRIPTION_MAX_LENGTH = 300;
/** 频道说明后缀：诚实口径，不承诺固定更新间隔 */
export const GROUP_RSS_CHANNEL_SUFFIX = "；由 GitHub Actions 定时抓取（可能延迟）";

/** 还原实体并压缩空白；随后由 escapeXml 负责 XML 转义 */
function cleanRssText(value: string): string {
  return decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
}

/** ISO 时间转 RFC 822；缺失或非法时回退 fallbackIso，再非法则回退 Unix 纪元 */
function toRssDate(iso: string | null | undefined, fallbackIso: string): string {
  const time = iso ? Date.parse(iso) : Number.NaN;
  if (!Number.isNaN(time)) return new Date(time).toUTCString();
  const fallbackTime = Date.parse(fallbackIso);
  if (!Number.isNaN(fallbackTime)) return new Date(fallbackTime).toUTCString();
  return new Date(0).toUTCString();
}

/** 没有 SITE_URL 时的站内相对地址：basePath 规范化后拼接，不依赖 import.meta.env */
function joinBasePath(basePath: string, pathname: string): string {
  const base = normalizeBasePath(basePath);
  const relative = pathname.replace(/^\/+/, "");
  return `${base}${relative}`;
}

function absoluteOrRelative(
  origin: string | URL | null | undefined,
  basePath: string,
  pathname: string,
): string {
  return buildCanonical(origin, basePath, pathname) ?? joinBasePath(basePath, pathname);
}

/** 来源 id → 展示名；未知来源退回 id（与 data.sourceLabel 同口径，但只依赖传入的 sources） */
function buildSourceLabelMap(sources: SourceInfo[]): Map<string, string> {
  return new Map(sources.map((source) => [source.id, source.label]));
}

/** 单条条目描述：「来源：X。」+ 摘要（去实体、压空白、截到 300 字）；无摘要时只写来源 */
function buildItemDescription(item: FeedItem, sourceLabelMap: Map<string, string>): string {
  const sourceLabel = sourceLabelMap.get(item.sourceId) ?? item.sourceId;
  const sourcePrefix = `来源：${sourceLabel}`;
  const summary = item.summary ? cleanRssText(item.summary) : "";
  if (!summary) return sourcePrefix;
  return `${sourcePrefix}。${clampText(summary, GROUP_RSS_DESCRIPTION_MAX_LENGTH)}`;
}

/** 取分组条目，按契约 v2 排序并转成 RSS item（最多 30 条） */
export function buildGroupRssItems(
  items: FeedItem[],
  sources: SourceInfo[],
  group: GroupId,
  generatedAt: string,
): RssItem[] {
  const sourceLabelMap = buildSourceLabelMap(sources);
  const groupItems = items.filter((item) => item.group === group).sort(byRankDesc).slice(0, GROUP_RSS_MAX_ITEMS);
  return groupItems.map((item) => {
    const title = cleanRssText(item.title) || item.url;
    return {
      title,
      link: item.url,
      guid: item.url,
      pubDate: toRssDate(item.publishedAt, generatedAt),
      description: buildItemDescription(item, sourceLabelMap),
    };
  });
}

export interface GroupRssChannelInput {
  group: GroupMeta;
  generatedAt: string;
  /** 站点 origin（无 SITE_URL 时传 null，退回带 base 的相对地址） */
  origin: string | URL | null | undefined;
  basePath: string;
}

/** 分组 RSS 频道元数据：标题、分组页地址、说明、语言、构建时间、自引用地址 */
export function buildGroupRssChannel(input: GroupRssChannelInput): RssChannel {
  const { group, generatedAt, origin, basePath } = input;
  return {
    title: `AI 日报 · ${group.label}`,
    link: absoluteOrRelative(origin, basePath, `/group/${group.id}/`),
    description: `${group.description}${GROUP_RSS_CHANNEL_SUFFIX}`,
    language: "zh-CN",
    lastBuildDate: toRssDate(generatedAt, generatedAt),
    selfUrl: absoluteOrRelative(origin, basePath, `/group/${group.id}/rss.xml`),
  };
}

export interface GroupRssFeedInput extends GroupRssChannelInput {
  items: FeedItem[];
  sources: SourceInfo[];
}

/** 生成完整分组 RSS 2.0 文档；分组无条目时仍输出合法空频道 */
export function buildGroupRssXml(input: GroupRssFeedInput): string {
  const channel = buildGroupRssChannel(input);
  const rssItems = buildGroupRssItems(input.items, input.sources, input.group.id, input.generatedAt);
  return buildRssXml(channel, rssItems);
}
