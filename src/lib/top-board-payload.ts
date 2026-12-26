/**
 * TopBoard 岛 props 的紧凑编码（纯函数；构建期在 index.astro 编码，客户端在 TopBoard 内解码）。
 *
 * 为什么需要：Astro 会把 props 序列化成属性文本并逐值包一层 [0, ...] / [1, [...]] 再做 HTML 实体转义，
 * 几百条 FeedItem / WeeklyBoardEntry 直接传入会让首页 HTML 膨胀近一倍。这里只投影 TopBoard 与 ItemRow
 * 真正消费的字段，让周榜条目复用「渲染字段完全一致」的日榜条目行（weekly-only 条目追加到表尾），
 * 再编码成行式文本；同时对 `~ | 换行 " & < > ' \` 与控制字符做转义，避免属性序列化时再被实体转义撑大体积。
 *
 * 解码结果与传入前的渲染行为一致：日榜条目保留 heatScore（热度条 / 默认 title 用），
 * 周榜条目 heatScore 固定 null（周榜显式传 heatTitle，不读 heatScore）。
 */
import type { FeedItem, GroupId, SourceInfo } from "./types";
import { WEEKLY_WINDOW_DAYS, type WeeklyBoard, type WeeklyBoardEntry } from "./weekly-board";

export const TOP_BOARD_PAYLOAD_VERSION = "topboard-v1";

/** TopBoard 只消费 sourceId → { id, label, site }，不传 ok / itemCount / error 等字段 */
export type TopBoardSource = Pick<SourceInfo, "id" | "label" | "site">;

export interface TopBoardPayloadInput {
  items: FeedItem[];
  weekly: WeeklyBoard;
  sources: TopBoardSource[];
  nowIso?: string;
}

export interface TopBoardPayloadData {
  items: FeedItem[];
  weekly: WeeklyBoard;
  sources: TopBoardSource[];
  nowIso?: string;
}

/** 投影后的条目：只保留 TopBoard / ItemRow 消费的 12 个字段（可空字段统一成 null，避免 undefined 差异） */
export interface ProjectedBoardItem {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  group: GroupId;
  heat: number | null;
  heatLabel: string | null;
  heatScore: number | null;
  summary: string | null;
  summarySource: "feed" | "ai" | null;
  matchedSources: string[];
  publishedAt: string | null;
}

const FIELD_SEPARATOR = "|";
const RECORD_SEPARATOR = "\n";
const ESCAPE_PREFIX = "~";

/** 单字符转义：`~<code>`；`~x` + 4 位十六进制保留给控制字符与行分隔符 */
const ESCAPE_CODE_BY_CHAR: Record<string, string> = {
  "~": "0",
  "|": "1",
  "\n": "2",
  "\r": "3",
  "\t": "4",
  '"': "5",
  "&": "6",
  "<": "7",
  ">": "8",
  "'": "9",
  "\\": "a",
};
const CHAR_BY_ESCAPE_CODE: Record<string, string> = {
  "0": "~",
  "1": "|",
  "2": "\n",
  "3": "\r",
  "4": "\t",
  "5": '"',
  "6": "&",
  "7": "<",
  "8": ">",
  "9": "'",
  "a": "\\",
  "b": ",",
};

function escapeField(value: string): string {
  let out = "";
  for (const char of value) {
    const escapeCode = ESCAPE_CODE_BY_CHAR[char];
    if (escapeCode !== undefined) {
      out += `${ESCAPE_PREFIX}${escapeCode}`;
      continue;
    }
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint < 0x20 || codePoint === 0x7f || codePoint === 0x2028 || codePoint === 0x2029) {
      out += `${ESCAPE_PREFIX}x${codePoint.toString(16).padStart(4, "0")}`;
      continue;
    }
    out += char;
  }
  return out;
}

/** matchedSources 列表：逐项转义后把逗号也转义成 `~b`，再用逗号连接 */
function encodeList(values: readonly string[]): string {
  return values.map((value) => escapeField(value).replaceAll(",", "~b")).join(",");
}

function decodeField(text: string): string {
  if (!text.includes(ESCAPE_PREFIX)) return text;
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char !== ESCAPE_PREFIX) {
      out += char;
      index += 1;
      continue;
    }
    const escapeCode = text[index + 1];
    if (escapeCode === "x") {
      const hex = text.slice(index + 2, index + 6);
      if (/^[0-9a-f]{4}$/i.test(hex)) {
        out += String.fromCharCode(parseInt(hex, 16));
        index += 6;
        continue;
      }
    }
    const mapped = escapeCode !== undefined ? CHAR_BY_ESCAPE_CODE[escapeCode] : undefined;
    if (mapped !== undefined) {
      out += mapped;
      index += 2;
      continue;
    }
    // 非法转义原样保留，避免解码崩溃
    out += char;
    index += 1;
  }
  return out;
}

function decodeList(text: string): string[] {
  if (text === "") return [];
  return text.split(",").map((entry) => decodeField(entry));
}

function formatNumber(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function parseNumber(text: string): number | null {
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function emptyToNull(text: string): string | null {
  return text === "" ? null : text;
}

function parseCount(text: string): number {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function projectTopBoardItem(item: FeedItem): ProjectedBoardItem {
  return {
    id: item.id,
    title: item.title,
    url: item.url,
    sourceId: item.sourceId,
    group: item.group,
    heat: typeof item.heat === "number" && Number.isFinite(item.heat) ? item.heat : null,
    heatLabel: typeof item.heatLabel === "string" ? item.heatLabel : null,
    heatScore: typeof item.heatScore === "number" && Number.isFinite(item.heatScore) ? item.heatScore : null,
    summary: typeof item.summary === "string" ? item.summary : null,
    summarySource: item.summarySource === "feed" || item.summarySource === "ai" ? item.summarySource : null,
    matchedSources: (item.matchedSources ?? []).filter(
      (value): value is string => typeof value === "string" && value !== "",
    ),
    publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : null,
  };
}

/**
 * 周榜条目与日榜条目的「渲染字段」是否相同：不含 heatScore（周榜固定 null 且不读它，
 * 日榜热榜读它），其余 11 个字段完全一致才允许复用同一行，保证渲染行为不变。
 */
function renderKey(fields: ProjectedBoardItem): string {
  return JSON.stringify([
    fields.id,
    fields.title,
    fields.url,
    fields.sourceId,
    fields.group,
    fields.heat,
    fields.heatLabel,
    fields.summary,
    fields.summarySource,
    fields.matchedSources,
    fields.publishedAt,
  ]);
}

function encodeItemRow(fields: ProjectedBoardItem): string {
  return [
    escapeField(fields.id),
    escapeField(fields.title),
    escapeField(fields.url),
    escapeField(fields.sourceId),
    escapeField(fields.group),
    formatNumber(fields.heat),
    escapeField(fields.heatLabel ?? ""),
    formatNumber(fields.heatScore),
    escapeField(fields.summary ?? ""),
    escapeField(fields.summarySource ?? ""),
    encodeList(fields.matchedSources),
    escapeField(fields.publishedAt ?? ""),
  ].join(FIELD_SEPARATOR);
}

function decodeItemRow(line: string): ProjectedBoardItem {
  const fields = line.split(FIELD_SEPARATOR);
  const summarySourceText = emptyToNull(decodeField(fields[9] ?? ""));
  return {
    id: decodeField(fields[0] ?? ""),
    title: decodeField(fields[1] ?? ""),
    url: decodeField(fields[2] ?? ""),
    sourceId: decodeField(fields[3] ?? ""),
    group: decodeField(fields[4] ?? "") as GroupId,
    heat: parseNumber(fields[5] ?? ""),
    heatLabel: emptyToNull(decodeField(fields[6] ?? "")),
    heatScore: parseNumber(fields[7] ?? ""),
    summary: emptyToNull(decodeField(fields[8] ?? "")),
    summarySource: summarySourceText === "feed" || summarySourceText === "ai" ? summarySourceText : null,
    matchedSources: decodeList(fields[10] ?? ""),
    publishedAt: emptyToNull(decodeField(fields[11] ?? "")),
  };
}

/**
 * 编码 TopBoard 载荷：
 * 行 0：版本号；行 1：周榜元信息 anchorDate|windowDays|days；行 2：nowIso；
 * 行 3：日榜条目数|总条目行数；随后是总条目行；再是周榜行数 + `itemIndex|totalScore|daysOn|scoredDays`；
 * 最后是来源数 + `id|label|site`。
 */
export function encodeTopBoardPayload(input: TopBoardPayloadInput): string {
  const itemRows: ProjectedBoardItem[] = [];
  const rowIndexByRenderKey = new Map<string, number>();
  for (const item of input.items) {
    const fields = projectTopBoardItem(item);
    const key = renderKey(fields);
    if (!rowIndexByRenderKey.has(key)) rowIndexByRenderKey.set(key, itemRows.length);
    itemRows.push(fields);
  }
  const dailyItemCount = itemRows.length;

  const weeklyRows = input.weekly.entries.map((entry) => {
    const fields = projectTopBoardItem(entry);
    const key = renderKey(fields);
    let itemIndex = rowIndexByRenderKey.get(key);
    if (itemIndex === undefined) {
      itemIndex = itemRows.length;
      itemRows.push(fields);
      rowIndexByRenderKey.set(key, itemIndex);
    }
    return { itemIndex, entry };
  });

  const lines: string[] = [
    TOP_BOARD_PAYLOAD_VERSION,
    [
      escapeField(input.weekly.anchorDate),
      formatNumber(input.weekly.windowDays),
      input.weekly.days.map(escapeField).join(","),
    ].join(FIELD_SEPARATOR),
    escapeField(input.nowIso ?? ""),
    `${dailyItemCount}${FIELD_SEPARATOR}${itemRows.length}`,
  ];
  for (const row of itemRows) lines.push(encodeItemRow(row));
  lines.push(String(weeklyRows.length));
  for (const { itemIndex, entry } of weeklyRows) {
    lines.push(
      [
        String(itemIndex),
        formatNumber(entry.totalScore),
        formatNumber(entry.daysOn),
        formatNumber(entry.scoredDays),
      ].join(FIELD_SEPARATOR),
    );
  }
  lines.push(String(input.sources.length));
  for (const source of input.sources) {
    lines.push(
      [escapeField(source.id), escapeField(source.label), escapeField(source.site ?? "")].join(
        FIELD_SEPARATOR,
      ),
    );
  }
  return lines.join(RECORD_SEPARATOR);
}

function emptyTopBoardData(): TopBoardPayloadData {
  return {
    items: [],
    weekly: { anchorDate: "", windowDays: WEEKLY_WINDOW_DAYS, days: [], entries: [] },
    sources: [],
  };
}

/** 解码 TopBoard 载荷；版本不符 / 结构损坏时返回空数据（客户端不崩） */
export function decodeTopBoardPayload(payload: string): TopBoardPayloadData {
  if (typeof payload !== "string" || payload === "") return emptyTopBoardData();
  try {
    const lines = payload.split(RECORD_SEPARATOR);
    if (lines[0] !== TOP_BOARD_PAYLOAD_VERSION) return emptyTopBoardData();
    let cursor = 1;

    const weeklyMetaFields = (lines[cursor++] ?? "").split(FIELD_SEPARATOR);
    const anchorDate = decodeField(weeklyMetaFields[0] ?? "");
    const windowDays = parseNumber(weeklyMetaFields[1] ?? "") ?? WEEKLY_WINDOW_DAYS;
    const days = (weeklyMetaFields[2] ?? "")
      .split(",")
      .filter((day) => day !== "")
      .map((day) => decodeField(day));

    const nowIso = emptyToNull(decodeField(lines[cursor++] ?? "")) ?? undefined;

    const countFields = (lines[cursor++] ?? "").split(FIELD_SEPARATOR);
    const dailyItemCount = parseCount(countFields[0] ?? "");
    const itemRowCount = parseCount(countFields[1] ?? "");
    const itemRows: ProjectedBoardItem[] = [];
    for (let index = 0; index < itemRowCount; index += 1) {
      itemRows.push(decodeItemRow(lines[cursor++] ?? ""));
    }

    const weeklyCount = parseCount(lines[cursor++] ?? "");
    const entries: WeeklyBoardEntry[] = [];
    for (let index = 0; index < weeklyCount; index += 1) {
      const rowFields = (lines[cursor++] ?? "").split(FIELD_SEPARATOR);
      const row = itemRows[Number(rowFields[0])];
      if (!row) continue;
      entries.push({
        ...row,
        heatScore: null,
        totalScore: parseNumber(rowFields[1] ?? "") ?? 0,
        daysOn: parseNumber(rowFields[2] ?? "") ?? 0,
        scoredDays: parseNumber(rowFields[3] ?? "") ?? 0,
        bestScore: null,
      });
    }

    const sourceCount = parseCount(lines[cursor++] ?? "");
    const sources: TopBoardSource[] = [];
    for (let index = 0; index < sourceCount; index += 1) {
      const sourceFields = (lines[cursor++] ?? "").split(FIELD_SEPARATOR);
      const source: TopBoardSource = {
        id: decodeField(sourceFields[0] ?? ""),
        label: decodeField(sourceFields[1] ?? ""),
      };
      const site = decodeField(sourceFields[2] ?? "");
      if (site !== "") source.site = site;
      sources.push(source);
    }

    const data: TopBoardPayloadData = {
      items: itemRows.slice(0, dailyItemCount),
      weekly: { anchorDate, windowDays, days, entries },
      sources,
    };
    if (nowIso !== undefined) data.nowIso = nowIso;
    return data;
  } catch {
    return emptyTopBoardData();
  }
}
