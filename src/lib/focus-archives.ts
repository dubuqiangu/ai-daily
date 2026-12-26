/**
 * 服务端读取 data/YYYY-MM-DD.json 归档并汇总成首页「信息聚焦」三张榜（仅构建期 / Node 侧使用）。
 * 目录缺失、文件解析失败或日期非法时跳过对应文件（无可用归档时返回三个空榜），不抛错中断构建。
 * 归档顶层可解析的 generatedAt 会透传给 buildFocusBoards 作为日界锚点。
 */
import { join } from "node:path";
import { readArchiveFiles } from "./archive-files";
import {
  buildFocusBoards,
  type FocusArchive,
  type FocusBoard,
  type FocusPeriod,
} from "./focus";

/** 读取归档并汇总三张聚焦榜；dataDir 缺省为 <cwd>/data */
export function loadFocusBoards(
  dataDir = join(process.cwd(), "data"),
): Record<FocusPeriod, FocusBoard> {
  const archives: FocusArchive[] = readArchiveFiles(dataDir).map((archive) => {
    const focusArchive: FocusArchive = { date: archive.date, items: archive.items };
    if (archive.generatedAt !== undefined) focusArchive.generatedAt = archive.generatedAt;
    return focusArchive;
  });

  return buildFocusBoards(archives);
}
