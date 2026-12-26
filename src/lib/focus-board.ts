/**
 * 聚焦榜组装：日期窗口、东八区日界、按归档生成的 daily / weekly / monthly 三张榜（纯函数）。
 */
import type { FeedItem } from "./types";
import {
  FOCUS_BOARD_SIZE,
  FOCUS_WINDOW_DAYS,
  type BuildFocusBoardOptions,
  type FocusArchive,
  type FocusBoard,
  type FocusPeriod,
} from "./focus-types";
import {
  addUnitOccurrence,
  aggregateCluster,
  clusterUnits,
  createUnit,
  isFocusCandidate,
  type FocusUnit,
} from "./focus-cluster";
import { buildFocusEntry, compareFocusEntries, selectFocusEntries } from "./focus-score";
import { normalizeFocusUrl } from "./focus-url";

const DAY_MS = 24 * 60 * 60 * 1000;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const DEFAULT_SIMILARITY_THRESHOLD = 0.6;
/** 东八区当日 23:59:59.999（UTC 15:59:59.999） */
const SHANGHAI_DAY_END_TIME = "T15:59:59.999Z";

/** 解析 YYYY-MM-DD 为 UTC 零点时间戳；格式或日历日期非法（如 2026-02-31）返回 null */
function parseArchiveDate(date: string): number | null {
  if (typeof date !== "string" || !CALENDAR_DATE_PATTERN.test(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === date ? timestamp : null;
}

/** 仅接受可解析的 ISO 时间戳字符串，否则返回 null（回退东八区日界） */
function parseGeneratedAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!ISO_TIMESTAMP_PATTERN.test(trimmed)) return null;
  return Number.isNaN(Date.parse(trimmed)) ? null : trimmed;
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

export function buildFocusBoard(
  archives: FocusArchive[],
  period: FocusPeriod,
  options: BuildFocusBoardOptions = {},
): FocusBoard {
  const windowDays = FOCUS_WINDOW_DAYS[period];
  const boardSize = resolveBoardSize(period, options.boardSize);
  const similarityThreshold = resolveSimilarityThreshold(options.similarityThreshold);

  const itemsByDate = new Map<string, FeedItem[]>();
  const generatedAtByDate = new Map<string, string>();
  for (const archive of archives) {
    if (!archive || parseArchiveDate(archive.date) === null) continue;
    itemsByDate.set(archive.date, Array.isArray(archive.items) ? archive.items : []);
    const generatedAt = parseGeneratedAt(archive.generatedAt);
    if (generatedAt !== null) generatedAtByDate.set(archive.date, generatedAt);
    else generatedAtByDate.delete(archive.date);
  }
  if (itemsByDate.size === 0) return emptyFocusBoard(period);

  const anchorDate =
    options.anchorDate !== undefined
      ? options.anchorDate
      : ([...itemsByDate.keys()].sort().at(-1) ?? "");
  if (parseArchiveDate(anchorDate) === null) return emptyFocusBoard(period);

  const days = selectFocusArchiveDates([...itemsByDate.keys()], anchorDate, windowDays);
  if (days.length === 0) return emptyFocusBoard(period);

  // 东八区日界，锚点取归档 generatedAt，缺省回退东八区当日 23:59:59.999
  const archiveGeneratedAt = generatedAtByDate.get(anchorDate);
  const anchorEnd =
    archiveGeneratedAt !== undefined
      ? Date.parse(archiveGeneratedAt)
      : Date.parse(`${anchorDate}${SHANGHAI_DAY_END_TIME}`);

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
      addUnitOccurrence(unit, date, item, options.sourceGroupById);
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

/** 同一份归档分别计算 daily / weekly / monthly 三张聚焦榜；options 透传给每张榜（如 sourceGroupById） */
export function buildFocusBoards(
  archives: FocusArchive[],
  options: BuildFocusBoardOptions = {},
): Record<FocusPeriod, FocusBoard> {
  return {
    daily: buildFocusBoard(archives, "daily", options),
    weekly: buildFocusBoard(archives, "weekly", options),
    monthly: buildFocusBoard(archives, "monthly", options),
  };
}
