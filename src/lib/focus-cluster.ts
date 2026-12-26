/**
 * 聚焦榜聚类：候选过滤、机构归一、URL 单元聚合、标题近重复并查集聚类。
 * 标题聚类前先剥离尾部出版方后缀（stripPublisherSuffix），只影响分词、不改展示标题。
 * 纯函数，无 Node/DOM 依赖。
 */
import type { FeedItem, GroupId } from "./types";
import type { FocusPeriod } from "./focus-types";
import { isGroupId } from "./groups";
import {
  hasTitleNumberConflict,
  stripPublisherSuffix,
  titleSimilarity,
  tokenizeTitle,
  type TitleTokens,
} from "./focus-tokens";

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const FRESH_CANDIDATE_HOURS = 48;
const TIME_PROXIMITY_MS = 3 * DAY_MS;

/**
 * 高频 token 的文档频率（posting 长度）上限：
 *   max(MIN_TOKEN_DOCUMENT_FREQUENCY, floor(unit 数 × TOKEN_DOCUMENT_FREQUENCY_RATIO))
 * MIN_TOKEN_DOCUMENT_FREQUENCY 是小规模数据的保底上限（≥ 400），
 * TOKEN_DOCUMENT_FREQUENCY_RATIO 让 30 天等大规模归档按比例抬高上限，
 * 避免 claude / openai / anthropic / 模型 这类常见词在真实规模下被误跳过；
 * 超过上限的 posting 直接跳过，避免常见词产生 O(n²) 候选对。
 */
const MIN_TOKEN_DOCUMENT_FREQUENCY = 400;
const TOKEN_DOCUMENT_FREQUENCY_RATIO = 0.25;

/**
 * 厂商官方源 → 厂商（机构）归一表；同一厂商的官网 / YouTube 等多个官方账号算 1 家。
 * 与 sources.yaml 中 group: official 且 enabled: true 的源保持一致（tests/sources.test.ts 校验）；
 * 禁用源（如 x-openai / weibo-moonshot / bili-moonshot）不再收录。
 */
export const OFFICIAL_VENDOR_BY_SOURCE: Readonly<Record<string, string>> = {
  "openai-news": "openai",
  "yt-openai": "openai",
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
  "meta-newsroom": "meta",
  "mistral-blog": "mistral",
  "yt-mistral": "mistral",
  "huggingface-blog": "huggingface",
  "yt-huggingface": "huggingface",
  "elevenlabs-blog": "elevenlabs",
  "yt-elevenlabs": "elevenlabs",
  "cursor-changelog": "cursor",
  "apple-ml": "apple",
  "aws-ml": "aws",
  "ai2-blog": "ai2",
  "suno-blog": "suno",
  "yt-suno": "suno",
  "github-ai-ml": "github",
  "yt-cohere": "cohere",
  "yt-runway": "runway",
  "yt-databricks": "databricks",
  "yt-figure": "figure",
  "yt-qwen": "qwen",
};

/** 机构（厂商）归一：official 组按厂商合并，其余组返回 sourceId 本身；未知 id 回退 sourceId */
export function sourceOrgId(sourceId: string, group: GroupId): string {
  if (group !== "official") return sourceId;
  return OFFICIAL_VENDOR_BY_SOURCE[sourceId] ?? sourceId;
}

/** matchedSources 没有 group 信息：命中厂商表即归一，否则按 sourceId 本身算一家 */
function orgIdForMatchedSource(sourceId: string): string {
  return OFFICIAL_VENDOR_BY_SOURCE[sourceId] ?? sourceId;
}

/**
 * matchedSources 里的单个来源计入 unit：
 * - 有真实分组（sourceGroupById）时按真实分组写入 groups，并按该分组做机构归一
 *   （official 走厂商表，其余分组返回 sourceId 本身）；
 * - 未知分组时回退旧口径：命中厂商表即归一，否则按 sourceId 算一家。
 */
function addMatchedSource(
  unit: FocusUnit,
  matchedSource: string,
  sourceGroupById: Readonly<Record<string, GroupId>> | undefined,
  addSourceForOrg: (orgId: string, sourceId: string) => void,
): void {
  const group = sourceGroupById?.[matchedSource];
  if (group !== undefined && isGroupId(group)) {
    addSourceForOrg(sourceOrgId(matchedSource, group), matchedSource);
    unit.groups.add(group);
    return;
  }
  addSourceForOrg(orgIdForMatchedSource(matchedSource), matchedSource);
}

export function numericHeatScore(item: FeedItem): number | null {
  return typeof item.heatScore === "number" && Number.isFinite(item.heatScore) ? item.heatScore : null;
}

export function parsePublishedTimestamp(value: string | null | undefined): number | null {
  if (typeof value !== "string" || value === "") return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function hasNonEmptyText(value: string | null | undefined): boolean {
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
export function compareLeaderItems(a: FeedItem, b: FeedItem): number {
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

export interface FocusUnit {
  urlKey: string;
  occurrences: UnitOccurrence[];
  leader: FeedItem;
  days: Set<string>;
  scoredDays: Set<string>;
  maxHeatScore: number | null;
  sources: Set<string>;
  orgs: Set<string>;
  /** orgId → 该机构在簇内出现过的 sourceId 集合（含 matchedSources） */
  orgSources: Map<string, Set<string>>;
  groups: Set<GroupId>;
  latestPublishedAt: number | null;
}

export function createUnit(urlKey: string, firstItem: FeedItem): FocusUnit {
  return {
    urlKey,
    occurrences: [],
    leader: firstItem,
    days: new Set<string>(),
    scoredDays: new Set<string>(),
    maxHeatScore: null,
    sources: new Set<string>(),
    orgs: new Set<string>(),
    orgSources: new Map<string, Set<string>>(),
    groups: new Set<GroupId>(),
    latestPublishedAt: null,
  };
}

export function addUnitOccurrence(
  unit: FocusUnit,
  date: string,
  item: FeedItem,
  sourceGroupById?: Readonly<Record<string, GroupId>>,
): void {
  unit.occurrences.push({ date, item });
  unit.days.add(date);
  const score = numericHeatScore(item);
  if (score !== null) {
    unit.scoredDays.add(date);
    unit.maxHeatScore = unit.maxHeatScore === null ? score : Math.max(unit.maxHeatScore, score);
  }
  const addSourceForOrg = (orgId: string, sourceId: string): void => {
    unit.sources.add(sourceId);
    unit.orgs.add(orgId);
    let orgSourceIds = unit.orgSources.get(orgId);
    if (!orgSourceIds) {
      orgSourceIds = new Set<string>();
      unit.orgSources.set(orgId, orgSourceIds);
    }
    orgSourceIds.add(sourceId);
  };
  addSourceForOrg(sourceOrgId(item.sourceId, item.group), item.sourceId);
  for (const matchedSource of item.matchedSources ?? []) {
    if (typeof matchedSource !== "string" || matchedSource === "") continue;
    addMatchedSource(unit, matchedSource, sourceGroupById, addSourceForOrg);
  }
  unit.groups.add(item.group);
  const published = parsePublishedTimestamp(item.publishedAt);
  if (published !== null && (unit.latestPublishedAt === null || published > unit.latestPublishedAt)) {
    unit.latestPublishedAt = published;
  }
  if (compareLeaderItems(item, unit.leader) < 0) unit.leader = item;
}

/**
 * 候选过滤：
 * - 条目必须有非空 sourceId、字符串 title、非空 url、合法 group；
 * - daily 只收最新归档日；official / newsletter / cn 需同时满足 publishedAt 可解析、
 *   published <= anchorEnd、anchorEnd - published <= 48h；github / ai-news / papers 不变；
 * - weekly / monthly 收窗口内全部合法条目。
 */
export function isFocusCandidate(item: FeedItem, period: FocusPeriod, anchorEnd: number): boolean {
  if (!item || typeof item !== "object") return false;
  if (!isGroupId(item.group)) return false;
  if (typeof item.sourceId !== "string" || item.sourceId === "") return false;
  if (typeof item.title !== "string") return false;
  if (typeof item.url !== "string" || item.url.trim() === "") return false;
  if (period !== "daily") return true;
  if (item.group === "github" || item.group === "ai-news" || item.group === "papers") return true;
  const published = parsePublishedTimestamp(item.publishedAt);
  if (published === null) return false;
  if (published > anchorEnd) return false;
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

/**
 * unit 内所有条目标题的分词结果（按原标题去重）：
 * 先剥离尾部出版方后缀（stripPublisherSuffix）再分词，避免「标题 - TechCrunch」这类后缀拉低相似度；
 * URL 单元内任一标题与对方任一标题足够相似即可合并。
 */
function collectUnitTitles(unit: FocusUnit): TitleTokens[] {
  const titles: TitleTokens[] = [];
  const seenTitles = new Set<string>();
  for (const occurrence of unit.occurrences) {
    const title = occurrence.item.title ?? "";
    if (seenTitles.has(title)) continue;
    seenTitles.add(title);
    titles.push(tokenizeTitle(stripPublisherSuffix(title)));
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

/**
 * 标题近重复聚类：倒排索引（ascii + cjk）+ 并查集，仅排除 github 组与时间过远。
 * 直接按 invertedIndex 插入顺序遍历每个 posting，对 posting 内每对 (a, b)：
 * 先判根是否相同，再判 canMergeUnits，最后 union（不再收集 / 排序全量候选对）。
 */
export function clusterUnits(units: FocusUnit[], threshold: number): FocusUnit[][] {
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

  const maxDocumentFrequency = Math.max(
    MIN_TOKEN_DOCUMENT_FREQUENCY,
    Math.floor(units.length * TOKEN_DOCUMENT_FREQUENCY_RATIO),
  );
  for (const posting of invertedIndex.values()) {
    if (posting.length < 2 || posting.length > maxDocumentFrequency) continue;
    for (let first = 0; first < posting.length; first += 1) {
      const indexA = posting[first];
      for (let second = first + 1; second < posting.length; second += 1) {
        const indexB = posting[second];
        if (findRoot(indexA) === findRoot(indexB)) continue;
        if (
          !canMergeUnits(units[indexA], units[indexB], unitTitles[indexA], unitTitles[indexB], threshold)
        ) {
          continue;
        }
        union(indexA, indexB);
      }
    }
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

export interface FocusCluster {
  units: FocusUnit[];
  leaderUnit: FocusUnit;
  leader: FeedItem;
  orgs: Set<string>;
  /** orgId → 该机构在簇内出现过的 sourceId 集合（含 matchedSources） */
  orgSources: Map<string, Set<string>>;
  groups: Set<GroupId>;
  days: Set<string>;
  scoredDays: Set<string>;
  maxHeatScore: number | null;
  mergedCount: number;
}

export function aggregateCluster(units: FocusUnit[]): FocusCluster {
  let leaderUnit = units[0];
  for (const unit of units) {
    if (compareLeaderItems(unit.leader, leaderUnit.leader) < 0) leaderUnit = unit;
  }
  const orgs = new Set<string>();
  const orgSources = new Map<string, Set<string>>();
  const groups = new Set<GroupId>();
  const days = new Set<string>();
  const scoredDays = new Set<string>();
  let maxHeatScore: number | null = null;
  let mergedCount = 0;
  for (const unit of units) {
    for (const org of unit.orgs) orgs.add(org);
    for (const [org, sourceIds] of unit.orgSources) {
      let clusterSourceIds = orgSources.get(org);
      if (!clusterSourceIds) {
        clusterSourceIds = new Set<string>();
        orgSources.set(org, clusterSourceIds);
      }
      for (const sourceId of sourceIds) clusterSourceIds.add(sourceId);
    }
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
    orgSources,
    groups,
    days,
    scoredDays,
    maxHeatScore,
    mergedCount,
  };
}
