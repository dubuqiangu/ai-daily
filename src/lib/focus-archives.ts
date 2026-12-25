/**
 * 服务端读取 data/YYYY-MM-DD.json 归档并汇总成首页「信息聚焦」三张榜（仅构建期 / Node 侧使用）。
 * 目录缺失、文件解析失败或日期非法时跳过对应文件（无可用归档时返回三个空榜），不抛错中断构建。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeedItem } from "./types";
import {
  buildFocusBoards,
  type FocusArchive,
  type FocusBoard,
  type FocusPeriod,
} from "./focus";

const ARCHIVE_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.json$/;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE_PATTERN.test(text)) return false;
  const timestamp = Date.parse(`${text}T00:00:00.000Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === text;
}

/** 读取归档并汇总三张聚焦榜；dataDir 缺省为 <cwd>/data */
export function loadFocusBoards(
  dataDir = join(process.cwd(), "data"),
): Record<FocusPeriod, FocusBoard> {
  let fileNames: string[];
  try {
    fileNames = readdirSync(dataDir);
  } catch {
    return buildFocusBoards([]);
  }

  const archives: FocusArchive[] = [];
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
    archives.push({ date, items: feedItems });
  }

  return buildFocusBoards(archives);
}
