/** 首页「信息聚焦」公共类型与常量（纯类型 / 纯常量，无运行时依赖）。 */
import type { FeedItem, GroupId } from "./types";

export type FocusPeriod = "daily" | "weekly" | "monthly";
export type FocusReason =
  | "multi-source"
  | "top-of-source"
  | "persistent"
  | "official-first"
  | "fresh";

export interface FocusArchive {
  /** YYYY-MM-DD */
  date: string;
  items: FeedItem[];
  /** 归档生成时间（ISO 字符串）；作为该归档的日界锚点，缺失或不可解析时回退东八区当日 23:59:59.999 */
  generatedAt?: string;
}

export interface FocusRelated {
  sourceId: string;
  orgId: string;
  /** 仅同链接收录（无独立标题 / 链接）时为 null */
  title: string | null;
  url: string | null;
  group: GroupId | null;
}

export interface FocusEntry {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  group: GroupId;
  heat: number | null;
  heatLabel: string | null;
  /** 簇内窗口最高名次分，可 null */
  heatScore: number | null;
  summary: string | null;
  publishedAt: string | null;
  focusScore: number;
  reasons: FocusReason[];
  related: FocusRelated[];
  /** 簇内独立来源 / 机构数（含 leader） */
  sourceCount: number;
  /** 其余来源 / 机构数（恒等于 sourceCount - 1，不随 related 截断） */
  relatedTotal: number;
  /** 出现过的归档天数（仅信息字段，不参与计分） */
  daysOn: number;
  /** 有数值 heatScore 的归档天数 */
  scoredDays: number;
  /** 簇内合并的原始条目出现次数（含 leader） */
  mergedCount: number;
}

export interface FocusBoard {
  period: FocusPeriod;
  windowDays: number;
  /** 最新归档日；无归档或窗口内无归档为 "" */
  anchorDate: string;
  /** 纳入的归档日期，升序 */
  days: string[];
  entries: FocusEntry[];
  candidateCount: number;
  clusterCount: number;
}

export const FOCUS_WINDOW_DAYS: Record<FocusPeriod, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

export const FOCUS_BOARD_SIZE: Record<FocusPeriod, number> = {
  daily: 8,
  weekly: 10,
  monthly: 12,
};

/** 入选门槛：只有聚焦分 ≥ 30 的条目才会进入聚焦榜（不足不补） */
export const MIN_FOCUS_SCORE = 30;

export interface BuildFocusBoardOptions {
  anchorDate?: string;
  boardSize?: number;
  similarityThreshold?: number;
  /**
   * sourceId → 所属分组（由调用方从数据里注入，focus-cluster 保持纯函数不读数据文件）。
   * 用于把 matchedSources 里的来源按真实分组计入 groups / 机构归一；缺失时回退厂商表。
   */
  sourceGroupById?: Readonly<Record<string, GroupId>>;
}
