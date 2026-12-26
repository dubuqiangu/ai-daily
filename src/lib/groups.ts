/**
 * 分组元数据单一来源：id / 展示名 / 榜单筛选短名 / 说明 / 强调色。
 * 首页分组卡片、关于页、TopBoard 与搜索页的分组筛选都从这里派生，避免多处清单漂移。
 * 纯常量、无运行时依赖（tests/ 可直接 import）。
 */
import type { GroupId } from "./types";

export interface GroupMeta {
  id: GroupId;
  label: string;
  /** 榜单 / 搜索筛选 chip 上的短名 */
  shortLabel: string;
  description: string;
  accent: string;
}

export const GROUPS: GroupMeta[] = [
  { id: "github", label: "GitHub 热榜", shortLabel: "GitHub", description: "趋势仓库与社区热门项目", accent: "#9b8ec4" },
  { id: "ai-news", label: "AI 新闻", shortLabel: "新闻", description: "行业动态与技术热点", accent: "#7fa6c4" },
  // 官方动态：低饱和鼠尾草绿（色相 ~76°），与薰衣草/蓝/赭黄/薄荷/玫瑰五个既有分组色拉开距离
  {
    id: "official",
    label: "官方动态",
    shortLabel: "官方",
    description: "AI 公司官网与官方账号的一手发布",
    accent: "#a5b47d",
  },
  { id: "papers", label: "论文", shortLabel: "论文", description: "AI 前沿研究与精读线索", accent: "#c4a86b" },
  { id: "newsletter", label: "Newsletter", shortLabel: "Newsletter", description: "编辑精选的每日速览", accent: "#6fbfa0" },
  { id: "cn", label: "中文源", shortLabel: "中文", description: "中文社区的深度观察", accent: "#c48a96" },
];

export const GROUP_IDS: GroupId[] = GROUPS.map((group) => group.id);

export function isGroupId(value: string): value is GroupId {
  return (GROUP_IDS as readonly string[]).includes(value);
}

export type GroupChipId = "all" | GroupId;

export interface GroupChip {
  id: GroupChipId;
  label: string;
}

/** 榜单与搜索共用的分组筛选 chip：全部 + 各分组短名（顺序与 GROUPS 一致） */
export const GROUP_CHIPS: GroupChip[] = [
  { id: "all", label: "全部" },
  ...GROUPS.map((group) => ({ id: group.id, label: group.shortLabel })),
];
