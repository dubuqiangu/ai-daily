/**
 * 服务端读取 data/YYYY-MM-DD.json 归档并汇总成首页周榜（仅在构建期 / Node 侧使用）。
 * 目录缺失、文件解析失败或日期非法时跳过对应文件（无可用归档时返回空周榜），不抛错中断构建。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeedItem } from "./types";
import {
  WEEKLY_WINDOW_DAYS,
  buildWeeklyBoard,
  type WeeklyArchive,
  type WeeklyBoard,
} from "./weekly-board";

const ARCHIVE_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.json$/;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function emptyWeeklyBoard(): WeeklyBoard {
  return { anchorDate: "", windowDays: WEEKLY_WINDOW_DAYS, days: [], entries: [] };
}

function isCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE_PATTERN.test(text)) return false;
  const timestamp = Date.parse(`${text}T00:00:00.000Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === text;
}

/** 读取归档并汇总周榜；dataDir 缺省为 <cwd>/data */
export function loadWeeklyBoard(dataDir = join(process.cwd(), "data")): WeeklyBoard {
  let fileNames: string[];
  try {
    fileNames = readdirSync(dataDir);
  } catch {
    return emptyWeeklyBoard();
  }

  const archives: WeeklyArchive[] = [];
  for (const fileName of [...fileNames].sort()) {
    const matched = ARCHIVE_FILE_PATTERN.exec(fileName);
    if (!matched) continue;
    const date = matched[1];
    if (!isCalendarDate(date)) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(join(dataDir, fileName), "utf8"));
    } catch {
      continue;
    }
    const items = (parsed as { items?: unknown } | null)?.items;
    if (!Array.isArray(items)) continue;
    const feedItems = items.filter(
      (item): item is FeedItem => Boolean(item) && typeof item === "object",
    );
    archives.push({ date, data: { items: feedItems } });
  }

  if (archives.length === 0) return emptyWeeklyBoard();
  return buildWeeklyBoard(archives);
}
