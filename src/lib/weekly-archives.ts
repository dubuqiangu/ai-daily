/**
 * 服务端读取 data/YYYY-MM-DD.json 归档并汇总成首页周榜（仅在构建期 / Node 侧使用）。
 * 目录缺失、文件解析失败或日期非法时跳过对应文件（无可用归档时返回空周榜），不抛错中断构建。
 */
import { join } from "node:path";
import { readArchiveFiles } from "./archive-files";
import {
  WEEKLY_WINDOW_DAYS,
  buildWeeklyBoard,
  type WeeklyArchive,
  type WeeklyBoard,
} from "./weekly-board";

function emptyWeeklyBoard(): WeeklyBoard {
  return { anchorDate: "", windowDays: WEEKLY_WINDOW_DAYS, days: [], entries: [] };
}

/** 读取归档并汇总周榜；dataDir 缺省为 <cwd>/data */
export function loadWeeklyBoard(dataDir = join(process.cwd(), "data")): WeeklyBoard {
  const archives: WeeklyArchive[] = readArchiveFiles(dataDir).map((archive) => ({
    date: archive.date,
    data: { items: archive.items },
  }));

  if (archives.length === 0) return emptyWeeklyBoard();
  return buildWeeklyBoard(archives);
}
