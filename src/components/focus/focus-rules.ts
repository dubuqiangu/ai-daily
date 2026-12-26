import type {
  FocusBoard as FocusBoardData,
  FocusEntry,
  FocusPeriod,
  FocusReason,
} from "@/lib/focus";
import { MIN_FOCUS_SCORE } from "@/lib/focus-types";

/** 入选门槛：直接取自 src/lib/focus-types.ts，避免 UI 与算法各写一份 30 */
export const FOCUS_MIN_SCORE = MIN_FOCUS_SCORE;

export const FOCUS_PERIOD_TITLES: Record<FocusPeriod, string> = {
  daily: "今日聚焦",
  weekly: "本周聚焦",
  monthly: "本月聚焦",
};

/** 始终可见的一行口径说明；详细规则收在「怎么选出」里 */
export const FOCUS_RULE_NOTE =
  "同一事件只留 1 条（同一链接，或标题高度相似的多篇报道合并）；按源内名次分、多来源共现、持续在榜与时效综合排序，并限制每组与同一来源的条数。这不是原始热度榜。";

export interface FocusRuleItem {
  label: string;
  detail: string;
}

/** 「怎么选出」展开项：每项口径与 src/lib/focus.ts 的规则一一对应，不写没有依据的数字 */
export const FOCUS_SCORE_RULES: FocusRuleItem[] = [
  {
    label: "热度分 0–60",
    detail: "窗口内单日最高源内名次分 × 0.6；没有名次分的来源记 0，不伪造热度。",
  },
  {
    label: "共现分 0–30",
    detail:
      "每多 1 家独立来源 / 机构 +10（同一厂商官网与视频算 1 家；同链接跨源收录也计入），上限 30。",
  },
  {
    label: "持续分 0–20",
    detail: "周榜 / 月榜按在榜且拿到源内名次分的天数，每多 1 天 +4，上限 20；日榜不计。",
  },
  {
    label: "首发分 0–10",
    detail: "簇内含官方动态来源、且被其他分组的来源报道。",
  },
  {
    label: "时效分 0–10",
    detail:
      "以归档生成时间为基准，24 小时内满分，每多 1 天 −3；未注明发布时间或晚于数据截至时间不计分；月榜不计。",
  },
  {
    label: "配额",
    detail: `每组最多 3 条、同一来源最多 2 条（不足时依次放宽）；只入选聚焦分 ≥ ${FOCUS_MIN_SCORE} 的条目，达标不足时榜单会少于 8 / 10 / 12 条，不补低分条目。`,
  },
  {
    label: "合并",
    detail:
      "标题近重复阈值 0.6：同厂商官网与视频、同一来源跨天近重复标题都会合并；版本号冲突（如 5.6 与 5.7）或 GitHub 仓库不合并。",
  },
];

/** 标题旁的范围徽章：日榜给归档日期，周 / 月榜给窗口天数，归档不足时如实标出已有天数 */
export function rangeLabel(board: FocusBoardData): string {
  if (board.period === "daily") {
    return board.anchorDate ? `${board.anchorDate} 归档` : "暂无归档";
  }
  const base = `近 ${board.windowDays} 天`;
  return board.days.length < board.windowDays
    ? `${base} · 已有 ${board.days.length} 天归档`
    : base;
}

/** 理由 chip 文案：与 FocusReason 一一对应 */
export function reasonLabel(reason: FocusReason, entry: FocusEntry, period: FocusPeriod): string {
  switch (reason) {
    case "multi-source":
      return `${entry.sourceCount} 家来源报道`;
    case "top-of-source":
      return period === "daily" ? "今日源内第 1" : "源内第 1";
    case "persistent":
      return `在榜 ${entry.scoredDays} 天`;
    case "official-first":
      return "官方首发";
    case "fresh":
      return "24 小时内";
  }
}
