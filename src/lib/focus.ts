/**
 * 首页「信息聚焦」：在近 1 / 7 / 30 天归档上做跨源聚类与聚焦分排序。
 *
 * 纯函数、无 Node/DOM/Astro 依赖（tests/ 可直接 import）；不 import scripts 或 data.ts。
 * 规则概览：
 *   1. 窗口：闭区间 [anchorDate - (windowDays - 1) 天, anchorDate]（UTC 日历日，升序，缺失日期跳过）；
 *   2. 候选过滤：daily 只用最新归档日，official / newsletter / cn 只收发布 48h 内（无 publishedAt 丢弃），
 *      github / ai-news / papers 全收；weekly / monthly 收窗口内全部条目；
 *   3. URL 单元：同规范化 URL 的条目跨天、跨源合并为一个 unit（来源含 matchedSources）；
 *   4. 机构归一：official 组按厂商归一（官网 / YouTube / X / 微博 / B 站算 1 家），仅用于 sourceCount / 共现分；
 *   5. 标题近重复：倒排索引 + 并查集聚类，允许同来源 / 同厂商合并，仅排除 github 组、
 *      发布时间相差 > 3 天（缺时间时要求归档日有交集）；相似度取三路最大：
 *      ASCII∪CJK 合并集 Jaccard、ASCII 词路径（各 ≥3 词且交集 ≥2）、CJK bigram 路径（各 ≥3 且交集 ≥3），
 *      数字/版本 token 双方均非空且无交集时直接判不相似；≥ 0.6 合并；
 *   6. 聚焦分 0–130 = 热度 0–60 + 共现 0–30 + 持续 0–20 + 首发 0–10 + 时效 0–10；
 *   7. 配额：每组保底 1 条 → 每组 ≤ 3 且同 sourceId ≤ 2 → 放宽组上限 → 放宽 sourceId 上限。
 */
import type { FeedItem, GroupId } from "./types";

export type FocusPeriod = "daily" | "weekly" | "monthly";
export type FocusReason =
  | "multi-source"
  | "top-of-source"
  | "persistent"
  | "official-first"
  | "fresh";

export interface FocusArchive {
  /** YYYY-MM-DD */
  date: string;
  items: FeedItem[];
}

export interface FocusRelated {
  sourceId: string;
  title: string;
  url: string;
  group: GroupId;
}

export interface FocusEntry {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  group: GroupId;
  heat: number | null;
  heatLabel: string | null;
  /** 簇内窗口最高名次分，可 null */
  heatScore: number | null;
  summary: string | null;
  publishedAt: string | null;
  focusScore: number;
  reasons: FocusReason[];
  related: FocusRelated[];
  /** 簇内独立来源 / 机构数（含 leader） */
  sourceCount: number;
  /** 出现过的归档天数 */
  daysOn: number;
  /** 有数值 heatScore 的归档天数 */
  scoredDays: number;
  /** 簇内合并的原始条目出现次数（含 leader） */
  mergedCount: number;
}

export interface FocusBoard {
  period: FocusPeriod;
  windowDays: number;
  /** 最新归档日；无归档为 "" */
  anchorDate: string;
  /** 纳入的归档日期，升序 */
  days: string[];
  entries: FocusEntry[];
  candidateCount: number;
  clusterCount: number;
}

export const FOCUS_WINDOW_DAYS: Record<FocusPeriod, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

export const FOCUS_BOARD_SIZE: Record<FocusPeriod, number> = {
  daily: 8,
  weekly: 10,
  monthly: 12,
};

export interface BuildFocusBoardOptions {
  anchorDate?: string;
  boardSize?: number;
  similarityThreshold?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_SIMILARITY_THRESHOLD = 0.6;
const FRESH_CANDIDATE_HOURS = 48;
const TIME_PROXIMITY_MS = 3 * DAY_MS;
const MAX_TOKEN_DOCUMENT_FREQUENCY = 200;
const MAX_RELATED = 8;
const MAX_PER_GROUP = 3;
const MAX_PER_SOURCE = 2;
const GROUP_ORDER: GroupId[] = ["github", "ai-news", "official", "papers", "newsletter", "cn"];

const TRACKING_PARAM_NAMES = new Set(["ref", "ref_src", "fbclid", "gclid", "mc_cid", "mc_eid"]);
const YOUTUBE_ID_PATTERN = /^[\w-]{6,}$/;

/** 厂商官方源 → 厂商（机构）归一表；同一厂商的官网 / YouTube / X / 微博 / B 站算 1 家 */
const OFFICIAL_VENDOR_BY_SOURCE: Record<string, string> = {
  "openai-news": "openai",
  "yt-openai": "openai",
  "x-openai": "openai",
  "anthropic-claude": "anthropic",
  "yt-anthropic": "anthropic",
  "google-deepmind": "google",
  "google-ai-blog": "google",
  "google-research": "google",
  "yt-deepmind": "google",
  "microsoft-research": "microsoft",
  "yt-microsoft-research": "microsoft",
  "nvidia-blog": "nvidia",
  "yt-nvidia": "nvidia",
  "mistral-blog": "mistral",
  "yt-mistral": "mistral",
  "huggingface-blog": "huggingface",
  "yt-huggingface": "huggingface",
  "elevenlabs-blog": "elevenlabs",
  "yt-elevenlabs": "elevenlabs",
  "suno-blog": "suno",
  "yt-suno": "suno",
  "weibo-moonshot": "moonshot",
  "bili-moonshot": "moonshot",
};

const TITLE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "these",
  "those",
  "are",
  "was",
  "were",
  "has",
  "have",
  "had",
  "will",
  "can",
  "could",
  "should",
  "would",
  "not",
  "but",
  "into",
  "over",
  "after",
  "before",
  "than",
  "then",
  "also",
  "more",
  "most",
  "all",
  "about",
  "how",
  "why",
  "what",
  "when",
  "who",
  "its",
  "it",
  "new",
  "ai",
  "by",
  "at",
  "as",
  "of",
  "to",
  "in",
  "on",
  "or",
  "an",
  "a",
  "is",
  "it",
  "you",
  "your",
  "our",
  "we",
  "us",
  "one",
  "two",
  "now",
  "just",
  "get",
  "gets",
  "got",
  "out",
  "up",
  "top",
  "best",
  "first",
  "launches",
  "launch",
  "announces",
  "announced",
  "releases",
  "released",
  "introducing",
  "introduces",
  "update",
  "updates",
  "available",
  "using",
  "use",
  "2024",
  "2025",
  "2026",
]);

/** 解析 YYYY-MM-DD 为 UTC 零点时间戳；格式或日历日期非法（如 2026-02-31）返回 null */
function parseArchiveDate(date: string): number | null {
  if (typeof date !== "string" || !CALENDAR_DATE_PATTERN.test(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === date ? timestamp : null;
}

/**
 * 选出参与聚焦榜的归档日期：闭区间 [anchorDate - (windowDays - 1) 天, anchorDate]（UTC 日历日）。
 * 返回去重后的升序数组；anchorDate 非法或 windowDays < 1 时返回空数组。
 */
export function selectFocusArchiveDates(
  availableDates: string[],
  anchorDate: string,
  windowDays: number,
): string[] {
  const anchorTimestamp = parseArchiveDate(anchorDate);
  if (anchorTimestamp === null || !Number.isFinite(windowDays) || windowDays < 1) return [];
  const windowSize = Math.floor(windowDays);
  const windowStart = anchorTimestamp - (windowSize - 1) * DAY_MS;
  const selectedDates = new Set<string>();
  for (const date of availableDates) {
    const timestamp = parseArchiveDate(date);
    if (timestamp === null) continue;
    if (timestamp >= windowStart && timestamp <= anchorTimestamp) selectedDates.add(date);
  }
  return [...selectedDates].sort();
}

/** 机构（厂商）归一：official 组按厂商合并，其余组返回 sourceId 本身；未知 id 回退 sourceId */
export function sourceOrgId(sourceId: string, group: GroupId): string {
  if (group !== "official") return sourceId;
  return OFFICIAL_VENDOR_BY_SOURCE[sourceId] ?? sourceId;
}

/** matchedSources 没有 group 信息：命中厂商表即归一，否则按 sourceId 本身算一家 */
function orgIdForMatchedSource(sourceId: string): string {
  return OFFICIAL_VENDOR_BY_SOURCE[sourceId] ?? sourceId;
}

function extractYouTubeVideoId(parsed: URL, hostWithoutWww: string): string | null {
  if (hostWithoutWww === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return id && YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }
  if (hostWithoutWww !== "youtube.com" && !hostWithoutWww.endsWith(".youtube.com")) return null;
  if (parsed.pathname === "/watch") {
    const videoId = parsed.searchParams.get("v");
    return videoId && YOUTUBE_ID_PATTERN.test(videoId) ? videoId : null;
  }
  const pathMatch = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)/);
  return pathMatch && YOUTUBE_ID_PATTERN.test(pathMatch[1]) ? pathMatch[1] : null;
}

/**
 * 规范化 URL 作为 URL 单元键：镜像 scripts/lib/url.ts 的 normalizeUrl 口径
 * （host 小写、去 www、去跟踪参数、去末尾斜杠、去 hash、arXiv abs 去版本号并升级 https），
 * 另把 YouTube 各种链接归一为 video id；非法 / 非 http(s) URL 原样返回。
 */
export function normalizeFocusUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return trimmed;

  parsed.hostname = parsed.hostname.toLowerCase();

  for (const key of [...parsed.searchParams.keys()]) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith("utm_") || TRACKING_PARAM_NAMES.has(lowerKey)) {
      parsed.searchParams.delete(key);
    }
  }
  parsed.searchParams.sort();

  if (parsed.pathname.length > 1) {
    const strippedPath = parsed.pathname.replace(/\/+$/, "");
    parsed.pathname = strippedPath || "/";
  }
  parsed.hash = "";

  const hostWithoutWww = parsed.hostname.replace(/^www\./, "");
  if (hostWithoutWww === "arxiv.org") {
    parsed.protocol = "https:";
    parsed.hostname = "arxiv.org";
    const absMatch = parsed.pathname.match(/^\/abs\/(\d{4}\.\d{4,5})(?:v\d+)?$/i);
    if (absMatch) parsed.pathname = `/abs/${absMatch[1]}`;
    return parsed.toString();
  }

  const youtubeId = extractYouTubeVideoId(parsed, hostWithoutWww);
  if (youtubeId) return `https://youtube.com/watch?v=${youtubeId}`;

  parsed.hostname = hostWithoutWww;
  return parsed.toString();
}

export interface TitleTokens {
  /** ASCII 字母数字词：长度 ≥ 3、去停用词、纯数字不算 */
  ascii: string[];
  /** 连续 CJK 段的字符 bigram（单字段丢弃） */
  cjk: string[];
  /** 数字 / 版本号 token（如 5.6、5、2026、4），去重 */
  numbers: string[];
}

/**
 * 标题分词：小写、去 URL、非字母数字/非 CJK 字符视为分隔（保留 `.` 识别版本号）。
 * 返回 { ascii, cjk, numbers }，三组各自去重且保持首次出现顺序。
 */
export function tokenizeTitle(title: string): TitleTokens {
  if (typeof title !== "string" || !title) return { ascii: [], cjk: [], numbers: [] };
  const normalized = title
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .toLowerCase()
    .replace(/[^a-z0-9.\p{Script=Han}]+/gu, " ");

  const asciiTokens = new Set<string>();
  for (const match of normalized.matchAll(/[a-z0-9]+/g)) {
    const word = match[0];
    if (/^\d+$/.test(word)) continue;
    if (word.length < 3 || TITLE_STOPWORDS.has(word)) continue;
    asciiTokens.add(word);
  }

  const cjkTokens = new Set<string>();
  for (const match of normalized.matchAll(/\p{Script=Han}+/gu)) {
    const run = match[0];
    if (run.length < 2) continue;
    for (let index = 0; index + 1 < run.length; index += 1) {
      cjkTokens.add(run.slice(index, index + 2));
    }
  }

  const numberTokens = new Set<string>();
  for (const match of normalized.matchAll(/\d+(?:\.\d+)*/g)) {
    numberTokens.add(match[0]);
  }

  return {
    ascii: [...asciiTokens],
    cjk: [...cjkTokens],
    numbers: [...numberTokens],
  };
}

function countIntersection(tokensA: Set<string>, tokensB: Set<string>): number {
  const [smaller, larger] = tokensA.size <= tokensB.size ? [tokensA, tokensB] : [tokensB, tokensA];
  let intersection = 0;
  for (const token of smaller) {
    if (larger.has(token)) intersection += 1;
  }
  return intersection;
}

function jaccardOfSets(tokensA: Set<string>, tokensB: Set<string>): number {
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  const intersection = countIntersection(tokensA, tokensB);
  if (intersection === 0) return 0;
  return intersection / (tokensA.size + tokensB.size - intersection);
}

/** 版本 / 数字冲突守卫：双方 numbers 都非空且交集为空 → 不相似（一方无数字不拦截） */
export function hasTitleNumberConflict(tokensA: TitleTokens, tokensB: TitleTokens): boolean {
  if (tokensA.numbers.length === 0 || tokensB.numbers.length === 0) return false;
  return countIntersection(new Set(tokensA.numbers), new Set(tokensB.numbers)) === 0;
}

/**
 * 标题相似度：取三路 Jaccard 的最大值（数字冲突时直接 0）：
 *   1. 合并集：ascii ∪ cjk；
 *   2. ASCII 路径：双方 ascii 各 ≥ 3 且交集 ≥ 2；
 *   3. CJK 路径：双方 cjk 各 ≥ 3 且交集 ≥ 3。
 */
export function titleSimilarity(tokensA: TitleTokens, tokensB: TitleTokens): number {
  if (hasTitleNumberConflict(tokensA, tokensB)) return 0;
  const asciiA = new Set(tokensA.ascii);
  const asciiB = new Set(tokensB.ascii);
  const cjkA = new Set(tokensA.cjk);
  const cjkB = new Set(tokensB.cjk);
  const mergedA = new Set([...tokensA.ascii, ...tokensA.cjk]);
  const mergedB = new Set([...tokensB.ascii, ...tokensB.cjk]);

  let best = jaccardOfSets(mergedA, mergedB);
  if (tokensA.ascii.length >= 3 && tokensB.ascii.length >= 3) {
    if (countIntersection(asciiA, asciiB) >= 2) {
      best = Math.max(best, jaccardOfSets(asciiA, asciiB));
    }
  }
  if (tokensA.cjk.length >= 3 && tokensB.cjk.length >= 3) {
    if (countIntersection(cjkA, cjkB) >= 3) {
      best = Math.max(best, jaccardOfSets(cjkA, cjkB));
    }
  }
  return best;
}

function numericHeatScore(item: FeedItem): number | null {
  return typeof item.heatScore === "number" && Number.isFinite(item.heatScore) ? item.heatScore : null;
}

function parsePublishedTimestamp(value: string | null | undefined): number | null {
  if (typeof value !== "string" || value === "") return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function hasNonEmptyText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

function isYouTubeUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || rawUrl === "") return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
  } catch {
    return /youtu\.?be/i.test(rawUrl);
  }
}

/** leader 规则：heatScore（null 视为 -1）↓ → 非 YouTube 优先 → 有摘要优先 → publishedAt ↓ → id ↑ */
function compareLeaderItems(a: FeedItem, b: FeedItem): number {
  const scoreA = numericHeatScore(a) ?? -1;
  const scoreB = numericHeatScore(b) ?? -1;
  if (scoreA !== scoreB) return scoreB - scoreA;

  const youtubeA = isYouTubeUrl(a.url) ? 1 : 0;
  const youtubeB = isYouTubeUrl(b.url) ? 1 : 0;
  if (youtubeA !== youtubeB) return youtubeA - youtubeB;

  const summaryA = hasNonEmptyText(a.summary) ? 1 : 0;
  const summaryB = hasNonEmptyText(b.summary) ? 1 : 0;
  if (summaryA !== summaryB) return summaryB - summaryA;

  const timeA = parsePublishedTimestamp(a.publishedAt);
  const timeB = parsePublishedTimestamp(b.publishedAt);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeB - timeA;
  }
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

interface UnitOccurrence {
  date: string;
  item: FeedItem;
}

interface FocusUnit {
  urlKey: string;
  occurrences: UnitOccurrence[];
  leader: FeedItem;
  days: Set<string>;
  scoredDays: Set<string>;
  maxHeatScore: number | null;
  sources: Set<string>;
  orgs: Set<string>;
  groups: Set<GroupId>;
  latestPublishedAt: number | null;
}

function createUnit(urlKey: string, firstItem: FeedItem): FocusUnit {
  return {
    urlKey,
    occurrences: [],
    leader: firstItem,
    days: new Set<string>(),
    scoredDays: new Set<string>(),
    maxHeatScore: null,
    sources: new Set<string>(),
    orgs: new Set<string>(),
    groups: new Set<GroupId>(),
    latestPublishedAt: null,
  };
}

function addUnitOccurrence(unit: FocusUnit, date: string, item: FeedItem): void {
  unit.occurrences.push({ date, item });
  unit.days.add(date);
  const score = numericHeatScore(item);
  if (score !== null) {
    unit.scoredDays.add(date);
    unit.maxHeatScore = unit.maxHeatScore === null ? score : Math.max(unit.maxHeatScore, score);
  }
  unit.sources.add(item.sourceId);
  unit.orgs.add(sourceOrgId(item.sourceId, item.group));
  for (const matchedSource of item.matchedSources ?? []) {
    if (typeof matchedSource !== "string" || matchedSource === "") continue;
    unit.sources.add(matchedSource);
    unit.orgs.add(orgIdForMatchedSource(matchedSource));
  }
  unit.groups.add(item.group);
  const published = parsePublishedTimestamp(item.publishedAt);
  if (published !== null && (unit.latestPublishedAt === null || published > unit.latestPublishedAt)) {
    unit.latestPublishedAt = published;
  }
  if (compareLeaderItems(item, unit.leader) < 0) unit.leader = item;
}

function isFocusCandidate(item: FeedItem, period: FocusPeriod, anchorEnd: number): boolean {
  if (!item || typeof item !== "object") return false;
  if (!GROUP_ORDER.includes(item.group)) return false;
  if (period !== "daily") return true;
  if (item.group === "github" || item.group === "ai-news" || item.group === "papers") return true;
  const published = parsePublishedTimestamp(item.publishedAt);
  if (published === null) return false;
  return anchorEnd - published <= FRESH_CANDIDATE_HOURS * HOUR_MS;
}

function sharesAny(source: Set<string>, other: Set<string>): boolean {
  for (const value of source) {
    if (other.has(value)) return true;
  }
  return false;
}

/** 合并范围：任一 unit 含 github 组不合并；时间邻近（都有最新 publishedAt 时差 ≤ 3 天，否则归档日有交集） */
function isWithinMergeWindow(unitA: FocusUnit, unitB: FocusUnit): boolean {
  if (unitA.groups.has("github") || unitB.groups.has("github")) return false;
  if (unitA.latestPublishedAt !== null && unitB.latestPublishedAt !== null) {
    return Math.abs(unitA.latestPublishedAt - unitB.latestPublishedAt) <= TIME_PROXIMITY_MS;
  }
  return sharesAny(unitA.days, unitB.days);
}

/** unit 内所有条目标题的分词结果（按标题去重）：URL 单元内任一标题与对方任一标题足够相似即可合并 */
function collectUnitTitles(unit: FocusUnit): TitleTokens[] {
  const titles: TitleTokens[] = [];
  const seenTitles = new Set<string>();
  for (const occurrence of unit.occurrences) {
    const title = occurrence.item.title ?? "";
    if (seenTitles.has(title)) continue;
    seenTitles.add(title);
    titles.push(tokenizeTitle(title));
  }
  return titles;
}

function canMergeUnits(
  unitA: FocusUnit,
  unitB: FocusUnit,
  titlesA: TitleTokens[],
  titlesB: TitleTokens[],
  threshold: number,
): boolean {
  if (!isWithinMergeWindow(unitA, unitB)) return false;
  for (const tokensA of titlesA) {
    for (const tokensB of titlesB) {
      if (hasTitleNumberConflict(tokensA, tokensB)) continue;
      if (titleSimilarity(tokensA, tokensB) >= threshold) return true;
    }
  }
  return false;
}

/** 标题近重复聚类：倒排索引（ascii + cjk）生成候选对 + 并查集，仅排除 github 组与时间过远 */
function clusterUnits(units: FocusUnit[], threshold: number): FocusUnit[][] {
  const unitTitles = units.map(collectUnitTitles);
  const invertedIndex = new Map<string, number[]>();
  unitTitles.forEach((titles, unitIndex) => {
    const indexedTokens = new Set<string>();
    for (const tokens of titles) {
      for (const token of tokens.ascii) indexedTokens.add(token);
      for (const token of tokens.cjk) indexedTokens.add(token);
    }
    for (const token of indexedTokens) {
      const posting = invertedIndex.get(token);
      if (posting) posting.push(unitIndex);
      else invertedIndex.set(token, [unitIndex]);
    }
  });

  const parent = units.map((_, unitIndex) => unitIndex);
  const findRoot = (unitIndex: number): number => {
    let current = unitIndex;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]];
      current = parent[current];
    }
    return current;
  };
  const union = (indexA: number, indexB: number): void => {
    const rootA = findRoot(indexA);
    const rootB = findRoot(indexB);
    if (rootA !== rootB) parent[rootB] = rootA;
  };

  const candidatePairs = new Set<string>();
  for (const posting of invertedIndex.values()) {
    if (posting.length < 2 || posting.length > MAX_TOKEN_DOCUMENT_FREQUENCY) continue;
    for (let first = 0; first < posting.length; first += 1) {
      for (let second = first + 1; second < posting.length; second += 1) {
        candidatePairs.add(`${posting[first]}:${posting[second]}`);
      }
    }
  }
  const sortedPairs = [...candidatePairs]
    .map((key) => key.split(":").map((part) => Number(part)))
    .sort((pairA, pairB) => pairA[0] - pairB[0] || pairA[1] - pairB[1]);

  for (const [indexA, indexB] of sortedPairs) {
    if (findRoot(indexA) === findRoot(indexB)) continue;
    if (!canMergeUnits(units[indexA], units[indexB], unitTitles[indexA], unitTitles[indexB], threshold)) {
      continue;
    }
    union(indexA, indexB);
  }

  const clustersByRoot = new Map<number, FocusUnit[]>();
  units.forEach((unit, unitIndex) => {
    const root = findRoot(unitIndex);
    const cluster = clustersByRoot.get(root);
    if (cluster) cluster.push(unit);
    else clustersByRoot.set(root, [unit]);
  });
  return [...clustersByRoot.values()];
}

interface FocusCluster {
  units: FocusUnit[];
  leaderUnit: FocusUnit;
  leader: FeedItem;
  orgs: Set<string>;
  groups: Set<GroupId>;
  days: Set<string>;
  scoredDays: Set<string>;
  maxHeatScore: number | null;
  mergedCount: number;
}

function aggregateCluster(units: FocusUnit[]): FocusCluster {
  let leaderUnit = units[0];
  for (const unit of units) {
    if (compareLeaderItems(unit.leader, leaderUnit.leader) < 0) leaderUnit = unit;
  }
  const orgs = new Set<string>();
  const groups = new Set<GroupId>();
  const days = new Set<string>();
  const scoredDays = new Set<string>();
  let maxHeatScore: number | null = null;
  let mergedCount = 0;
  for (const unit of units) {
    for (const org of unit.orgs) orgs.add(org);
    for (const group of unit.groups) groups.add(group);
    for (const day of unit.days) days.add(day);
    for (const day of unit.scoredDays) scoredDays.add(day);
    if (unit.maxHeatScore !== null) {
      maxHeatScore = maxHeatScore === null ? unit.maxHeatScore : Math.max(maxHeatScore, unit.maxHeatScore);
    }
    mergedCount += unit.occurrences.length;
  }
  return {
    units,
    leaderUnit,
    leader: leaderUnit.leader,
    orgs,
    groups,
    days,
    scoredDays,
    maxHeatScore,
    mergedCount,
  };
}

function computeFreshnessScore(period: FocusPeriod, leader: FeedItem, anchorEnd: number): number {
  if (period === "monthly") return 0;
  if (leader.publishedAt === null || leader.publishedAt === undefined) return 10;
  const published = Date.parse(leader.publishedAt);
  if (Number.isNaN(published)) return 10;
  const ageHours = Math.max(0, (anchorEnd - published) / HOUR_MS);
  if (ageHours <= 24) return 10;
  return Math.max(0, 10 - 3 * Math.ceil((ageHours - 24) / 24));
}

function compareRelatedUnits(unitA: FocusUnit, unitB: FocusUnit): number {
  const scoreA = unitA.maxHeatScore;
  const scoreB = unitB.maxHeatScore;
  if (scoreA !== scoreB) {
    if (scoreA === null) return 1;
    if (scoreB === null) return -1;
    return scoreB - scoreA;
  }
  const timeA = parsePublishedTimestamp(unitA.leader.publishedAt);
  const timeB = parsePublishedTimestamp(unitB.leader.publishedAt);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeB - timeA;
  }
  if (unitA.leader.sourceId === unitB.leader.sourceId) return 0;
  return unitA.leader.sourceId < unitB.leader.sourceId ? -1 : 1;
}

function buildRelatedEntries(cluster: FocusCluster): FocusRelated[] {
  const bestUnitBySource = new Map<string, FocusUnit>();
  for (const unit of cluster.units) {
    if (unit === cluster.leaderUnit) continue;
    const sourceId = unit.leader.sourceId;
    const existing = bestUnitBySource.get(sourceId);
    if (!existing || compareLeaderItems(unit.leader, existing.leader) < 0) {
      bestUnitBySource.set(sourceId, unit);
    }
  }
  return [...bestUnitBySource.values()]
    .sort(compareRelatedUnits)
    .slice(0, MAX_RELATED)
    .map((unit) => ({
      sourceId: unit.leader.sourceId,
      title: unit.leader.title,
      url: unit.leader.url,
      group: unit.leader.group,
    }));
}

function buildFocusEntry(
  cluster: FocusCluster,
  period: FocusPeriod,
  anchorEnd: number,
): FocusEntry {
  const leader = cluster.leader;
  const sourceCount = cluster.orgs.size;
  const daysOn = cluster.days.size;
  const scoredDays = cluster.scoredDays.size;
  const maxHeatScore = cluster.maxHeatScore;

  const heatPart = (maxHeatScore ?? 0) * 0.6;
  const cooccurrencePart = Math.min(30, Math.max(0, sourceCount - 1) * 10);
  const persistenceDays = scoredDays > 0 ? scoredDays : daysOn;
  const persistencePart =
    period === "daily" ? 0 : Math.min(20, Math.max(0, persistenceDays - 1) * 4);
  const hasNonOfficialGroup = [...cluster.groups].some((group) => group !== "official");
  const officialFirstPart = leader.group === "official" && hasNonOfficialGroup ? 10 : 0;
  const freshnessPart = computeFreshnessScore(period, leader, anchorEnd);
  const focusScore =
    Math.round(
      (heatPart + cooccurrencePart + persistencePart + officialFirstPart + freshnessPart) * 10,
    ) / 10;

  const reasons: FocusReason[] = [];
  if (sourceCount >= 2) reasons.push("multi-source");
  if (maxHeatScore !== null && maxHeatScore >= 100) reasons.push("top-of-source");
  if (
    period !== "daily" &&
    (scoredDays >= 2 || (scoredDays === 0 && daysOn >= 3))
  ) {
    reasons.push("persistent");
  }
  if (officialFirstPart > 0) reasons.push("official-first");
  if (period !== "monthly" && freshnessPart === 10) reasons.push("fresh");

  return {
    id: leader.id,
    title: leader.title,
    url: leader.url,
    sourceId: leader.sourceId,
    group: leader.group,
    heat: typeof leader.heat === "number" && Number.isFinite(leader.heat) ? leader.heat : null,
    heatLabel: hasNonEmptyText(leader.heatLabel) ? (leader.heatLabel as string) : null,
    heatScore: maxHeatScore,
    summary: hasNonEmptyText(leader.summary) ? (leader.summary as string) : null,
    publishedAt: leader.publishedAt ?? null,
    focusScore,
    reasons,
    related: buildRelatedEntries(cluster),
    sourceCount,
    daysOn,
    scoredDays,
    mergedCount: cluster.mergedCount,
  };
}

function compareFocusEntries(a: FocusEntry, b: FocusEntry): number {
  if (a.focusScore !== b.focusScore) return b.focusScore - a.focusScore;
  const timeA = parsePublishedTimestamp(a.publishedAt);
  const timeB = parsePublishedTimestamp(b.publishedAt);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeB - timeA;
  }
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function emptyFocusBoard(period: FocusPeriod): FocusBoard {
  return {
    period,
    windowDays: FOCUS_WINDOW_DAYS[period],
    anchorDate: "",
    days: [],
    entries: [],
    candidateCount: 0,
    clusterCount: 0,
  };
}

function resolveBoardSize(period: FocusPeriod, requested: number | undefined): number {
  if (typeof requested === "number" && Number.isFinite(requested)) {
    return Math.max(0, Math.floor(requested));
  }
  return FOCUS_BOARD_SIZE[period];
}

function resolveSimilarityThreshold(requested: number | undefined): number {
  if (typeof requested === "number" && Number.isFinite(requested)) return requested;
  return DEFAULT_SIMILARITY_THRESHOLD;
}

/** 配额选取：每组保底 1 → 每组 ≤3 且同 sourceId ≤2 → 放宽组上限 → 放宽 sourceId 上限 */
function selectFocusEntries(candidates: FocusEntry[], boardSize: number): FocusEntry[] {
  const selected: FocusEntry[] = [];
  const selectedIds = new Set<string>();
  const groupCounts = new Map<GroupId, number>();
  const sourceCounts = new Map<string, number>();

  const selectEntry = (entry: FocusEntry): void => {
    selected.push(entry);
    selectedIds.add(entry.id);
    groupCounts.set(entry.group, (groupCounts.get(entry.group) ?? 0) + 1);
    sourceCounts.set(entry.sourceId, (sourceCounts.get(entry.sourceId) ?? 0) + 1);
  };

  // Pass 1：按组顺序每组保底 1 条
  for (const group of GROUP_ORDER) {
    if (selected.length >= boardSize) break;
    const candidate = candidates.find(
      (entry) => !selectedIds.has(entry.id) && entry.group === group,
    );
    if (candidate) selectEntry(candidate);
  }

  // Pass 2：每组 ≤3、同 sourceId ≤2
  for (const entry of candidates) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    if ((groupCounts.get(entry.group) ?? 0) >= MAX_PER_GROUP) continue;
    if ((sourceCounts.get(entry.sourceId) ?? 0) >= MAX_PER_SOURCE) continue;
    selectEntry(entry);
  }

  // Pass 3a：放宽组上限，仍守同 sourceId ≤2
  for (const entry of candidates) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    if ((sourceCounts.get(entry.sourceId) ?? 0) >= MAX_PER_SOURCE) continue;
    selectEntry(entry);
  }

  // Pass 3b：放宽 sourceId 上限补满
  for (const entry of candidates) {
    if (selected.length >= boardSize) break;
    if (selectedIds.has(entry.id)) continue;
    selectEntry(entry);
  }

  return selected.sort(compareFocusEntries);
}

export function buildFocusBoard(
  archives: FocusArchive[],
  period: FocusPeriod,
  options: BuildFocusBoardOptions = {},
): FocusBoard {
  const windowDays = FOCUS_WINDOW_DAYS[period];
  const boardSize = resolveBoardSize(period, options.boardSize);
  const similarityThreshold = resolveSimilarityThreshold(options.similarityThreshold);

  const itemsByDate = new Map<string, FeedItem[]>();
  for (const archive of archives) {
    if (!archive || parseArchiveDate(archive.date) === null) continue;
    itemsByDate.set(archive.date, Array.isArray(archive.items) ? archive.items : []);
  }
  if (itemsByDate.size === 0) return emptyFocusBoard(period);

  const anchorDate =
    options.anchorDate !== undefined
      ? options.anchorDate
      : ([...itemsByDate.keys()].sort().at(-1) ?? "");
  if (parseArchiveDate(anchorDate) === null) return emptyFocusBoard(period);

  const days = selectFocusArchiveDates([...itemsByDate.keys()], anchorDate, windowDays);
  if (days.length === 0) {
    return {
      period,
      windowDays,
      anchorDate,
      days: [],
      entries: [],
      candidateCount: 0,
      clusterCount: 0,
    };
  }

  const anchorEnd = Date.parse(`${anchorDate}T23:59:59.999Z`);
  const unitsByUrl = new Map<string, FocusUnit>();
  let candidateCount = 0;
  for (const date of days) {
    for (const item of itemsByDate.get(date) ?? []) {
      if (!isFocusCandidate(item, period, anchorEnd)) continue;
      const rawUrl = typeof item.url === "string" ? item.url.trim() : "";
      if (!rawUrl) continue;
      candidateCount += 1;
      const urlKey = normalizeFocusUrl(rawUrl);
      let unit = unitsByUrl.get(urlKey);
      if (!unit) {
        unit = createUnit(urlKey, item);
        unitsByUrl.set(urlKey, unit);
      }
      addUnitOccurrence(unit, date, item);
    }
  }

  const units = [...unitsByUrl.values()];
  const clusters = clusterUnits(units, similarityThreshold).map(aggregateCluster);
  const candidates = clusters
    .map((cluster) => buildFocusEntry(cluster, period, anchorEnd))
    .sort(compareFocusEntries);
  const entries = selectFocusEntries(candidates, boardSize);

  return {
    period,
    windowDays,
    anchorDate,
    days,
    entries,
    candidateCount,
    clusterCount: clusters.length,
  };
}

/** 同一份归档分别计算 daily / weekly / monthly 三张聚焦榜 */
export function buildFocusBoards(archives: FocusArchive[]): Record<FocusPeriod, FocusBoard> {
  return {
    daily: buildFocusBoard(archives, "daily"),
    weekly: buildFocusBoard(archives, "weekly"),
    monthly: buildFocusBoard(archives, "monthly"),
  };
}
