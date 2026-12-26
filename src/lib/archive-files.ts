/**
 * 服务端读取 data/YYYY-MM-DD.json 归档（仅构建期 / Node 侧使用）。
 * 按文件名升序读取；只接受文件名匹配 YYYY-MM-DD.json 且日历日期合法的文件；
 * 坏 JSON、items 非数组或目录缺失时跳过对应文件，不抛错中断构建。
 * 顶层 generatedAt 仅在为可解析的 ISO 字符串时保留，否则省略。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FeedItem } from "./types";

const ARCHIVE_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.json$/;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export interface ArchiveFileRecord {
  /** YYYY-MM-DD */
  date: string;
  /** 可解析的归档生成时间；缺失或非法时省略 */
  generatedAt?: string;
  items: FeedItem[];
}

function isCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE_PATTERN.test(text)) return false;
  const timestamp = Date.parse(`${text}T00:00:00.000Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === text;
}

function parseGeneratedAt(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!ISO_TIMESTAMP_PATTERN.test(trimmed)) return undefined;
  return Number.isNaN(Date.parse(trimmed)) ? undefined : trimmed;
}

/** 读取 dataDir 下全部合法归档；dataDir 缺省为 <cwd>/data */
export function readArchiveFiles(dataDir = join(process.cwd(), "data")): ArchiveFileRecord[] {
  let fileNames: string[];
  try {
    fileNames = readdirSync(dataDir);
  } catch {
    return [];
  }

  const archives: ArchiveFileRecord[] = [];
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
    const parsedRecord = parsed as { items?: unknown; generatedAt?: unknown } | null;
    const items = parsedRecord?.items;
    if (!Array.isArray(items)) continue;
    const feedItems = items.filter(
      (item): item is FeedItem => Boolean(item) && typeof item === "object",
    );
    const generatedAt = parseGeneratedAt(parsedRecord?.generatedAt);
    const archive: ArchiveFileRecord = { date, items: feedItems };
    if (generatedAt !== undefined) archive.generatedAt = generatedAt;
    archives.push(archive);
  }
  return archives;
}
