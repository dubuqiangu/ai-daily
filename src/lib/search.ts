/**
 * 全站搜索的纯逻辑：分词、匹配、排序、索引构建。
 * 不依赖 Astro / DOM，也不 import @/lib/data（索引端点负责把 feed 传进来），
 * 可直接被客户端组件与 node 单测复用。
 */
import { GROUP_CHIPS } from "./groups";
import { clampText } from "./seo";
import type { FeedData, GroupId } from "./types";

export type SearchGroupFilter = "all" | GroupId;

export interface SearchGroupChip {
  id: SearchGroupFilter;
  label: string;
}

/** 与 TopBoard 的分组筛选共用 groups.ts 的单一清单（全部 + 各分组短名，同名同序） */
export const SEARCH_GROUP_CHIPS: SearchGroupChip[] = GROUP_CHIPS;

export function isSearchGroupFilter(value: string | null | undefined): value is SearchGroupFilter {
  if (!value) return false;
  return SEARCH_GROUP_CHIPS.some((chip) => chip.id === value);
}

export function searchGroupLabel(group: SearchGroupFilter): string {
  return SEARCH_GROUP_CHIPS.find((chip) => chip.id === group)?.label ?? "全部";
}

/** 索引里的精简条目：字段与 FeedItem 兼容，可直接交给 ItemRow 渲染；空字段在索引里省略以控制体积 */
export interface SearchEntry {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  sourceLabel: string;
  group: GroupId;
  summary?: string;
  summarySource?: "feed" | "ai";
  publishedAt: string | null;
  heat?: number;
  heatLabel?: string;
  heatScore?: number;
  heatMode?: "cumulative";
  matchedSources?: string[];
}

export interface SearchIndex {
  generatedAt: string;
  total: number;
  entries: SearchEntry[];
}

/** 索引里摘要最多保留的字符数（列表行只显示两行，再长也没意义） */
export const SEARCH_SUMMARY_MAX_LENGTH = 200;

/** 连续空白（含全角空格、换行、制表）压成一个普通空格并去首尾 */
export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** 查询分词：小写、按空白拆分、去掉重复词；空查询返回空数组 */
export function tokenizeQuery(raw: string): string[] {
  const normalized = (raw ?? "").toLowerCase().trim();
  if (!normalized) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalized.split(/\s+/)) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    tokens.push(part);
  }
  return tokens;
}

/** 单个词是否出现在任一字字段的匹配器；词 → 匹配器缓存在模块级，避免每条都重新编译正则 */
const tokenMatcherCache = new Map<string, (field: string) => boolean>();
/** 缓存容量上限：超限时整体清空（每次查询的词表很短，清空后重新编译即可，避免缓存无限增长） */
const TOKEN_MATCHER_CACHE_LIMIT = 500;

const ASCII_NON_SPACE = /^[\x21-\x7e]+$/;
const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\]/g;
const ASCII_ALNUM = /[a-z0-9]/;

/**
 * 分词后的匹配规则：
 * - ASCII 词（含字母或数字）按整词匹配，前后不能紧邻字母 / 数字：
 *   "openai" 命中 "OpenAI"、"OpenAI-compatible"，但不命中 "openaicom"；"ai" 不命中 "OpenAI"。
 * - 其他词（中文等 CJK、符号）按子串匹配："开源" 命中 "开源模型"，"论文" 命中 "顶会论文"。
 * 多个词之间是与（AND）关系：每个词都要在标题、摘要或来源名之一出现。
 */
function compileTokenMatcher(token: string): (field: string) => boolean {
  if (ASCII_NON_SPACE.test(token) && ASCII_ALNUM.test(token)) {
    const escaped = token.replace(REGEXP_SPECIAL, "\\$&");
    const wordPattern = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`);
    return (field) => wordPattern.test(field);
  }
  return (field) => field.includes(token);
}

function tokenMatcher(token: string): (field: string) => boolean {
  let matcher = tokenMatcherCache.get(token);
  if (!matcher) {
    matcher = compileTokenMatcher(token);
    if (tokenMatcherCache.size >= TOKEN_MATCHER_CACHE_LIMIT) tokenMatcherCache.clear();
    tokenMatcherCache.set(token, matcher);
  }
  return matcher;
}

/** 单个词是否出现在任一字字段里（大小写不敏感、空白归一化） */
function entryFields(entry: SearchEntry): [string, string, string] {
  return [
    normalizeWhitespace(entry.title).toLowerCase(),
    normalizeWhitespace(entry.summary ?? "").toLowerCase(),
    normalizeWhitespace(entry.sourceLabel).toLowerCase(),
  ];
}

/** 多词 AND 匹配：每个词都要命中标题、摘要或来源名之一；空词表视为全部命中 */
export function matchSearchItem(entry: SearchEntry, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const fields = entryFields(entry);
  return tokens.every((token) => {
    const matches = tokenMatcher(token);
    return fields.some((field) => matches(field));
  });
}

const TITLE_MATCH_WEIGHT = 3;
const SUMMARY_MATCH_WEIGHT = 2;
const SOURCE_MATCH_WEIGHT = 1;

/** 相关度：标题命中权重 3 > 摘要 2 > 来源 1，按命中词数累加 */
export function relevanceScore(entry: SearchEntry, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const [title, summary, source] = entryFields(entry);
  let score = 0;
  for (const token of tokens) {
    const matches = tokenMatcher(token);
    if (matches(title)) score += TITLE_MATCH_WEIGHT;
    if (matches(summary)) score += SUMMARY_MATCH_WEIGHT;
    if (matches(source)) score += SOURCE_MATCH_WEIGHT;
  }
  return score;
}

function publishedTime(entry: SearchEntry): number | null {
  if (!entry.publishedAt) return null;
  const time = Date.parse(entry.publishedAt);
  return Number.isNaN(time) ? null : time;
}

/** 默认排序（契约 v2）：heatScore 降序（无分靠后）→ publishedAt 降序（无时间靠后）→ id 升序 */
export function compareByRank(a: SearchEntry, b: SearchEntry): number {
  const scoreA = typeof a.heatScore === "number" ? a.heatScore : null;
  const scoreB = typeof b.heatScore === "number" ? b.heatScore : null;
  if (scoreA !== null && scoreB === null) return -1;
  if (scoreA === null && scoreB !== null) return 1;
  if (scoreA !== null && scoreB !== null && scoreA !== scoreB) return scoreB - scoreA;

  const timeA = publishedTime(a);
  const timeB = publishedTime(b);
  if (timeA !== null && timeB === null) return -1;
  if (timeA === null && timeB !== null) return 1;
  if (timeA !== null && timeB !== null && timeA !== timeB) return timeB - timeA;

  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * 搜索入口：按分组范围 + 关键词返回排序后的条目（不修改入参）。
 * 空查询按默认热度顺序返回该范围全部条目，供页面展示「先看看这些」或分组浏览。
 */
export function searchEntries(
  entries: SearchEntry[],
  query: string,
  group: SearchGroupFilter = "all",
): SearchEntry[] {
  const scoped = group === "all" ? entries : entries.filter((entry) => entry.group === group);
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [...scoped].sort(compareByRank);

  const matchers = tokens.map(tokenMatcher);
  const matched: { entry: SearchEntry; score: number }[] = [];
  for (const entry of scoped) {
    const [title, summary, source] = entryFields(entry);
    if (!matchers.every((matches) => matches(title) || matches(summary) || matches(source))) continue;
    let score = 0;
    for (const matches of matchers) {
      if (matches(title)) score += TITLE_MATCH_WEIGHT;
      if (matches(summary)) score += SUMMARY_MATCH_WEIGHT;
      if (matches(source)) score += SOURCE_MATCH_WEIGHT;
    }
    matched.push({ entry, score });
  }
  matched.sort((a, b) => b.score - a.score || compareByRank(a.entry, b.entry));
  return matched.map((item) => item.entry);
}

/** 构建客户端搜索索引（构建期调用）：精简字段、省略空值、摘要截断，保证 JSON 体积可控 */
export function buildSearchIndex(feed: FeedData): SearchIndex {
  const sourceById = new Map(feed.sources.map((source) => [source.id, source]));
  const entries: SearchEntry[] = feed.items.map((item) => {
    const source = sourceById.get(item.sourceId);
    const entry: SearchEntry = {
      id: item.id,
      title: item.title,
      url: item.url,
      sourceId: item.sourceId,
      sourceLabel: source?.label ?? item.sourceId,
      group: item.group,
      publishedAt: item.publishedAt ?? null,
    };

    const summary = clampText(item.summary?.trim() ?? "", SEARCH_SUMMARY_MAX_LENGTH);
    if (summary) entry.summary = summary;
    if (item.summarySource) entry.summarySource = item.summarySource;

    if (typeof item.heatScore === "number") entry.heatScore = item.heatScore;
    const heatLabel = item.heatLabel?.trim();
    if (heatLabel) entry.heatLabel = heatLabel;
    else if (typeof item.heat === "number") entry.heat = item.heat;

    if (source?.heatMode === "cumulative") entry.heatMode = "cumulative";

    const matchedSources = (item.matchedSources ?? []).filter(Boolean);
    if (matchedSources.length > 0) entry.matchedSources = matchedSources;

    return entry;
  });

  return {
    generatedAt: feed.generatedAt,
    total: entries.length,
    entries,
  };
}
