/**
 * 服务端读取 data/YYYY-MM-DD.json 归档并汇总成首页「信息聚焦」三张榜（仅构建期 / Node 侧使用）。
 * 目录缺失、文件解析失败或日期非法时跳过对应文件（无可用归档时返回三个空榜），不抛错中断构建。
 * 归档顶层可解析的 generatedAt 会透传给 buildFocusBoards 作为日界锚点；
 * <dataDir>/latest.json 的 sources[].id/group 会注入 sourceGroupById，
 * 让 matchedSources 里的来源按真实分组计入 groups 与机构归一（缺失或解析失败时为空映射）。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readArchiveFiles } from "./archive-files";
import {
  buildFocusBoards,
  type FocusArchive,
  type FocusBoard,
  type FocusPeriod,
} from "./focus";
import { isGroupId } from "./groups";
import type { GroupId } from "./types";

/** 从 <dataDir>/latest.json 的 sources 构造 sourceId → group；缺失 / 解析失败 / 结构不符时返回空对象 */
function readSourceGroupById(dataDir: string): Readonly<Record<string, GroupId>> {
  const groupById: Record<string, GroupId> = {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(dataDir, "latest.json"), "utf8"));
  } catch {
    return groupById;
  }
  const sources = (parsed as { sources?: unknown } | null)?.sources;
  if (!Array.isArray(sources)) return groupById;
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    const { id, group } = source as { id?: unknown; group?: unknown };
    if (typeof id !== "string" || id === "" || typeof group !== "string") continue;
    if (isGroupId(group)) groupById[id] = group;
  }
  return groupById;
}

/** 读取归档并汇总三张聚焦榜；dataDir 缺省为 <cwd>/data */
export function loadFocusBoards(
  dataDir = join(process.cwd(), "data"),
): Record<FocusPeriod, FocusBoard> {
  const archives: FocusArchive[] = readArchiveFiles(dataDir).map((archive) => {
    const focusArchive: FocusArchive = { date: archive.date, items: archive.items };
    if (archive.generatedAt !== undefined) focusArchive.generatedAt = archive.generatedAt;
    return focusArchive;
  });

  return buildFocusBoards(archives, { sourceGroupById: readSourceGroupById(dataDir) });
}
