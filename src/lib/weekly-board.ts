/**
 * 首页「全站热门」周榜：把近 7 天归档按 URL 合并，每天沿用同一套源内名次分（heatScore）累加。
 *
 * 纯函数、无 Node/DOM/Astro 依赖（tests/ 可直接 import）；不 import data.ts（它带 JSON import）。
 * 契约见 docs/contract.md「首页周榜（第 10 轮新增）」：
 *   - 窗口：[anchorDate - (windowDays - 1) 天, anchorDate]（UTC 日历日，闭区间），缺失日期自然跳过；
 *   - 合并：同 URL 跨天合并，daysOn = 出现过的归档天数，scoredDays = 有数值 heatScore 的天数，
 *     totalScore = 各天 heatScore 之和（null 不计不补 0），bestScore = 各天最高 heatScore（从未计分则 null）；
 *   - 代表字段取窗口内最后一次出现的条目；周榜条目 heatScore 固定为 null（不是单日名次分）；
 *   - 排序：有计分天的排在从未计分之前 → totalScore↓ → daysOn↓ → bestScore↓（null 最后）→ publishedAt↓ → id↑；
 *     从未计分的条目按 publishedAt↓ → id↑；
 *   - 候选池：每个源各取周榜排序前 perSourceCap（默认 12）条，再全局排序。
 */
import type { FeedItem } from "./types";

export const WEEKLY_WINDOW_DAYS = 7;
export const WEEKLY_PER_SOURCE_CAP = 12;

export interface WeeklyBoardEntry extends FeedItem {
  heatScore: null;
  totalScore: number;
  daysOn: number;
  scoredDays: number;
  bestScore: number | null;
}

export interface WeeklyBoard {
  /** 最新归档日期 YYYY-MM-DD；无归档时为 "" */
  anchorDate: string;
  windowDays: number;
  /** 实际纳入的归档日期，升序 */
  days: string[];
  /** 已按 compareWeeklyEntries 全局排序的候选池 */
  entries: WeeklyBoardEntry[];
}

export interface WeeklyArchive {
  date: string;
  data: { items: FeedItem[] };
}

export interface WeeklyBoardOptions {
  windowDays?: number;
  perSourceCap?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 解析 YYYY-MM-DD 为 UTC 零点时间戳；格式或日历日期非法（如 2026-02-31）返回 null */
function parseArchiveDate(date: string): number | null {
  if (!CALENDAR_DATE_PATTERN.test(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === date ? timestamp : null;
}

/**
 * 选出参与周榜的归档日期：闭区间 [anchorDate - (windowDays - 1) 天, anchorDate]（UTC 日历日）。
 * 返回去重后的升序数组；anchorDate 非法或 windowDays < 1 时返回空数组。
 */
export function selectWeeklyArchiveDates(
  availableDates: string[],
  anchorDate: string,
  windowDays = WEEKLY_WINDOW_DAYS,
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

function publishedTimestamp(item: FeedItem): number | null {
  if (!item.publishedAt) return null;
  const timestamp = Date.parse(item.publishedAt);
  return Number.isNaN(timestamp) ? null : timestamp;
}

/** 发布时间倒序，无时间排最后（与 data.ts 的 byPublishedDesc 同口径，这里独立实现以保持纯函数） */
function comparePublishedDesc(a: FeedItem, b: FeedItem): number {
  const timeA = publishedTimestamp(a);
  const timeB = publishedTimestamp(b);
  if (timeA === null && timeB === null) return 0;
  if (timeA === null) return 1;
  if (timeB === null) return -1;
  return timeB - timeA;
}

function compareItemIdAsc(a: FeedItem, b: FeedItem): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * 周榜排序（契约统一）：
 *   有计分天（scoredDays > 0）的排在从未计分之前；
 *   计分条目：totalScore 降序 → daysOn 降序 → bestScore 降序（null 最后）→ publishedAt 降序 → id 升序；
 *   从未计分的条目：publishedAt 降序 → id 升序（累计型条目不会靠上榜天数抬高排名）。
 */
export function compareWeeklyEntries(a: WeeklyBoardEntry, b: WeeklyBoardEntry): number {
  const aScored = a.scoredDays > 0;
  const bScored = b.scoredDays > 0;
  if (aScored !== bScored) return aScored ? -1 : 1;
  if (!aScored) return comparePublishedDesc(a, b) || compareItemIdAsc(a, b);

  if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
  if (a.daysOn !== b.daysOn) return b.daysOn - a.daysOn;
  if (a.bestScore !== b.bestScore) {
    if (a.bestScore === null) return 1;
    if (b.bestScore === null) return -1;
    return b.bestScore - a.bestScore;
  }
  return comparePublishedDesc(a, b) || compareItemIdAsc(a, b);
}

interface MergedWeeklyAccumulator {
  representative: FeedItem;
  occurrenceDays: Set<string>;
  /** 每个归档日该 URL 的数值型 heatScore（每天只取最后一次出现的那条；null 表示当天不计分） */
  scoresByDay: Map<string, number | null>;
}

/** 汇总某条目的累计分口径：只累加数值型 heatScore；总分为 0 且无计分天时 bestScore 为 null */
function summarizeWeeklyScores(scoresByDay: Map<string, number | null>): {
  totalScore: number;
  scoredDays: number;
  bestScore: number | null;
} {
  let totalScore = 0;
  let scoredDays = 0;
  let bestScore: number | null = null;
  for (const score of scoresByDay.values()) {
    if (score === null) continue;
    scoredDays += 1;
    totalScore += score;
    bestScore = bestScore === null ? score : Math.max(bestScore, score);
  }
  return { totalScore, scoredDays, bestScore };
}

/** 构建周榜：重复日期以后出现者为准；空白 url 的条目跳过；无有效归档时返回空周榜 */
export function buildWeeklyBoard(
  archives: WeeklyArchive[],
  options: WeeklyBoardOptions = {},
): WeeklyBoard {
  const windowDays = options.windowDays ?? WEEKLY_WINDOW_DAYS;
  const perSourceCap = options.perSourceCap ?? WEEKLY_PER_SOURCE_CAP;

  const itemsByDate = new Map<string, FeedItem[]>();
  for (const archive of archives) {
    if (!archive || parseArchiveDate(archive.date) === null) continue;
    itemsByDate.set(archive.date, archive.data?.items ?? []);
  }
  if (itemsByDate.size === 0) {
    return { anchorDate: "", windowDays, days: [], entries: [] };
  }

  const anchorDate = [...itemsByDate.keys()].sort().at(-1) ?? "";
  const days = selectWeeklyArchiveDates([...itemsByDate.keys()], anchorDate, windowDays);
  if (days.length === 0) {
    return { anchorDate, windowDays, days: [], entries: [] };
  }

  const mergedByUrl = new Map<string, MergedWeeklyAccumulator>();
  // days 升序：后出现的日期覆盖代表字段；同一归档内靠后的条目覆盖靠前的条目
  for (const date of days) {
    for (const item of itemsByDate.get(date) ?? []) {
      if (!item || typeof item !== "object") continue;
      const urlKey = typeof item.url === "string" ? item.url.trim() : "";
      if (!urlKey) continue;
      const score =
        typeof item.heatScore === "number" && Number.isFinite(item.heatScore) ? item.heatScore : null;

      const accumulator = mergedByUrl.get(urlKey);
      if (!accumulator) {
        mergedByUrl.set(urlKey, {
          representative: item,
          occurrenceDays: new Set([date]),
          scoresByDay: new Map([[date, score]]),
        });
        continue;
      }

      accumulator.representative = item;
      accumulator.occurrenceDays.add(date);
      // 同一天同一 URL 以最后出现的条目为准（与代表字段口径一致）
      accumulator.scoresByDay.set(date, score);
    }
  }

  const weeklyEntries: WeeklyBoardEntry[] = [];
  for (const accumulator of mergedByUrl.values()) {
    const { totalScore, scoredDays, bestScore } = summarizeWeeklyScores(accumulator.scoresByDay);
    weeklyEntries.push({
      ...accumulator.representative,
      heatScore: null,
      totalScore,
      daysOn: accumulator.occurrenceDays.size,
      scoredDays,
      bestScore,
    });
  }

  const entriesBySource = new Map<string, WeeklyBoardEntry[]>();
  for (const entry of weeklyEntries) {
    const list = entriesBySource.get(entry.sourceId);
    if (list) list.push(entry);
    else entriesBySource.set(entry.sourceId, [entry]);
  }

  const sourceCap = Number.isFinite(perSourceCap)
    ? Math.max(0, Math.floor(perSourceCap))
    : WEEKLY_PER_SOURCE_CAP;
  const candidatePool: WeeklyBoardEntry[] = [];
  for (const sourceEntries of entriesBySource.values()) {
    candidatePool.push(...[...sourceEntries].sort(compareWeeklyEntries).slice(0, sourceCap));
  }
  candidatePool.sort(compareWeeklyEntries);

  return { anchorDate, windowDays, days, entries: candidatePool };
}
