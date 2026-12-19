import rawFeed from "../../data/latest.json";
import type { FeedData, FeedItem, GroupId, SourceInfo } from "./types";
import { isSafeExternalUrl } from "./url";

export const feed = rawFeed as unknown as FeedData;

export const GROUPS: { id: GroupId; label: string; description: string; accent: string }[] = [
  { id: "github", label: "GitHub 热榜", description: "趋势仓库与社区热门项目", accent: "#8b5cf6" },
  { id: "ai-news", label: "AI 新闻", description: "行业动态与技术热点", accent: "#38bdf8" },
  { id: "papers", label: "论文", description: "AI 前沿研究与精读线索", accent: "#eab308" },
  { id: "newsletter", label: "Newsletter", description: "编辑精选的每日速览", accent: "#34d399" },
  { id: "cn", label: "中文源", description: "中文社区的深度观察", accent: "#fb7185" },
];

/** 每个源一个颜色标识（newsnow 风格）；未知源按 id 哈希出稳定色相 */
const SOURCE_COLORS: Record<string, string> = {
  "github-trending": "#a78bfa",
  trendshift: "#34d399",
  hellogithub: "#fbbf24",
  "hacker-news": "#fb923c",
  techmeme: "#38bdf8",
  aihot: "#fb7185",
  aiguanchao: "#e879f9",
  "hf-papers": "#eab308",
  alphaxiv: "#818cf8",
  "papers-cool": "#2dd4bf",
  "tldr-ai": "#60a5fa",
  "rundown-ai": "#a3e635",
  "bens-bites": "#f97316",
  jiqizhixin: "#f87171",
  qbitai: "#f472b6",
};

export function sourceColor(sourceId: string): string {
  const known = SOURCE_COLORS[sourceId];
  if (known) return known;
  let hash = 0;
  for (const char of sourceId) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return `hsl(${hash} 72% 62%)`;
}

export const sourcesById = new Map<string, SourceInfo>(feed.sources.map((source) => [source.id, source]));

/** sourceId → 展示名；未知源退回 id */
export function sourceLabel(sourceId: string): string {
  return sourcesById.get(sourceId)?.label ?? sourceId;
}

/** sourceId → 官网地址（只放行 http/https）；没有 site 或地址非法时返回 null，由调用方回退成纯文本 */
export function sourceSite(sourceId: string | null | undefined): string | null {
  if (!sourceId) return null;
  const site = sourcesById.get(sourceId)?.site?.trim();
  return site && isSafeExternalUrl(site) ? site : null;
}

/** 发布时间戳；缺失或非法时返回 null（调用方按「无时间」处理，绝不当作 0） */
function publishedTimestamp(item: FeedItem): number | null {
  if (!item.publishedAt) return null;
  const time = Date.parse(item.publishedAt);
  return Number.isNaN(time) ? null : time;
}

/** 发布时间倒序；没有时间的排在有时间的后面 */
export function comparePublishedDesc(a: FeedItem, b: FeedItem): number {
  const timeA = publishedTimestamp(a);
  const timeB = publishedTimestamp(b);
  if (timeA === null && timeB === null) return 0;
  if (timeA === null) return 1;
  if (timeB === null) return -1;
  return timeB - timeA;
}

function compareItemId(a: FeedItem, b: FeedItem): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** 按发布时间倒序，时间相同按 id 稳定排序 */
export function byPublishedDesc(a: FeedItem, b: FeedItem): number {
  return comparePublishedDesc(a, b) || compareItemId(a, b);
}

/**
 * 契约 v2 排序键：heatScore 降序 → publishedAt 降序 → id。
 * 无 heatScore 的条目排在带分条目之后，按 publishedAt 降序（无时间放最后）。
 * 不得跨源比较原始 heat（各源量纲不同）。
 */
export function byRankDesc(a: FeedItem, b: FeedItem): number {
  const scoreA = typeof a.heatScore === "number" ? a.heatScore : null;
  const scoreB = typeof b.heatScore === "number" ? b.heatScore : null;
  if (scoreA !== null && scoreB === null) return -1;
  if (scoreA === null && scoreB !== null) return 1;
  if (scoreA !== null && scoreB !== null && scoreA !== scoreB) return scoreB - scoreA;
  return byPublishedDesc(a, b);
}

/** 是否带有源内名次分（heatScore）；没有时榜单退化为按时间倒序 */
export function hasHeatData(items: FeedItem[]): boolean {
  return items.some((item) => typeof item.heatScore === "number");
}

export function sortByRank(items: FeedItem[]): FeedItem[] {
  return [...items].sort(byRankDesc);
}

/**
 * 总览榜候选池：每个源各取按契约排序的前 N（去重）。
 * 任意组别 / 任意隐藏源组合下的全局前 10 与组内前 10 都包含在这个池子里
 * （同一个源最多贡献 10 条，所以每源 12 条足够留余量）；
 * 静态站点不必把全量条目序列化进 HTML。
 */
export function topBoardItems(perSource = 12): FeedItem[] {
  const bySource = new Map<string, FeedItem[]>();
  for (const item of feed.items) {
    const list = bySource.get(item.sourceId);
    if (list) list.push(item);
    else bySource.set(item.sourceId, [item]);
  }
  const picked = new Map<string, FeedItem>();
  for (const sourceItems of bySource.values()) {
    for (const item of sortByRank(sourceItems).slice(0, perSource)) picked.set(item.id, item);
  }
  return [...picked.values()];
}

export function itemsInGroup(group: GroupId): FeedItem[] {
  return feed.items.filter((item) => item.group === group);
}

export function sourcesInGroup(group: GroupId): SourceInfo[] {
  return feed.sources.filter((source) => source.group === group);
}

export function groupCount(group: GroupId): number {
  return itemsInGroup(group).length;
}
