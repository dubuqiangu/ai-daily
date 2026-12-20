/**
 * 「本期总览」摘要文本与分组分布：日报页总览卡与首页「今日日报」卡共用。
 *
 * 纯函数、无 IO：输入解析后的 DailyDocument，输出可直接渲染的文本与数据。
 * 规则：
 *   1. 文档自带「今日概要」时优先使用；若结尾是悬空省略号（数据侧截断在半句），
 *      退回到最近一个完整分句并补句号，避免卡片上出现「……在…」这种半句。
 *   2. 没有「今日概要」时，从统计行、分组条数与今日要点确定性拼出一段中文总结；
 *      只用文档里已有的数字、来源名与标题，不补外部事实，不用省略号。
 *   3. doc.unknown（结构无法识别、页面回退原始 Markdown）或没有可用数据时返回 null，
 *      页面据此不渲染结构化总览卡。
 */
import { GROUPS } from "./data";
import type { DailyDocument, DailyGroupSection } from "./daily-document";
import type { GroupId } from "./types";

export type DailyOverviewSource = "overview" | "generated";

export interface DailyOverview {
  text: string;
  source: DailyOverviewSource;
}

export interface DailyGroupBreakdown {
  key: string;
  groupId: GroupId | null;
  label: string;
  count: number;
  /** 占各分组条目合计的百分比（四舍五入取整） */
  sharePercent: number;
  accent: string;
  href: string | null;
  /** 在原始 sections 里的序号（用于稳定排序，见 buildDailyGroupBreakdown） */
  sectionIndex: number;
}

/** 摘要由结构化数据生成时，卡片上的说明文案（日报页与首页共用，口径一致） */
export const DAILY_OVERVIEW_GENERATED_NOTE = "根据本期分组与要点数据整理";

const FALLBACK_ACCENT = "var(--muted-foreground)";
const TRAILING_ELLIPSIS = /(?:…|\.{3,})+$/;
const CLAUSE_BOUNDARIES = ["。", "！", "？", "；", "，", "、", "："];
const SENTENCE_ENDINGS = ["。", "！", "？", ".", "!", "?"];

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 保证文本以句末标点收尾（已有句末标点则不动，否则去掉尾随分句标点补句号） */
function closeSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (SENTENCE_ENDINGS.some((ending) => trimmed.endsWith(ending))) return trimmed;
  const core = trimmed.replace(/[，、；：,;:]+$/, "").trim();
  return core ? `${core}。` : "";
}

/**
 * 清洗「今日概要」：压缩空白；若结尾是省略号（说明数据侧截断在半句上），
 * 退回到最近一个完整分句（。！？；，、：）再补句号；找不到分句时才原样补句号。
 */
export function sanitizeOverviewText(raw: string): string {
  const normalized = normalizeWhitespace(raw);
  if (!normalized) return "";
  if (!TRAILING_ELLIPSIS.test(normalized)) return normalized;

  const withoutEllipsis = normalized.replace(TRAILING_ELLIPSIS, "").trim();
  if (!withoutEllipsis) return "";

  let boundaryIndex = -1;
  for (const boundary of CLAUSE_BOUNDARIES) {
    boundaryIndex = Math.max(boundaryIndex, withoutEllipsis.lastIndexOf(boundary));
  }
  const head = boundaryIndex >= 0 ? withoutEllipsis.slice(0, boundaryIndex + 1) : withoutEllipsis;
  return closeSentence(head);
}

function resolveSectionMeta(section: DailyGroupSection): { label: string; accent: string } {
  const meta = section.groupId ? GROUPS.find((group) => group.id === section.groupId) : undefined;
  return {
    label: meta?.label ?? section.heading,
    accent: meta?.accent ?? FALLBACK_ACCENT,
  };
}

function sectionItemCount(section: DailyGroupSection): number {
  return section.totalCount ?? section.entries.length;
}

/**
 * 各分组条数（只保留有条目的分组），按条数降序、同数按原顺序；
 * 百分比以这些分组的条目合计为分母，与页面上「各组占比」的条形宽度一致。
 */
export function buildDailyGroupBreakdown(doc: DailyDocument): DailyGroupBreakdown[] {
  const rows = doc.sections
    .map((section, sectionIndex) => ({ section, sectionIndex, count: sectionItemCount(section) }))
    .filter((row) => row.count > 0);

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return rows
    .map((row) => {
      const { label, accent } = resolveSectionMeta(row.section);
      return {
        key: `${row.section.heading}-${row.sectionIndex}`,
        groupId: row.section.groupId,
        label,
        count: row.count,
        sharePercent: total > 0 ? Math.round((row.count / total) * 100) : 0,
        accent,
        href: row.section.groupHref ?? (row.section.groupId ? `/group/${row.section.groupId}/` : null),
        sectionIndex: row.sectionIndex,
      };
    })
    .sort((left, right) => right.count - left.count || left.sectionIndex - right.sectionIndex);
}

function buildScaleSentence(doc: DailyDocument, totalItems: number, groupCount: number): string | null {
  const parts: string[] = [];
  if (totalItems > 0) parts.push(`本期共 ${totalItems} 条`);
  if (typeof doc.sourceCount === "number" && doc.sourceCount > 0) {
    parts.push(`来自 ${doc.sourceCount} 个来源`);
  }
  if (parts.length > 0) {
    const coverage = groupCount > 0 ? `，分布在 ${groupCount} 个分组` : "";
    return `${parts.join("，")}${coverage}。`;
  }
  return groupCount > 0 ? `本期条目分布在 ${groupCount} 个分组。` : null;
}

function buildDistributionSentence(breakdown: DailyGroupBreakdown[]): string | null {
  const largest = breakdown[0];
  if (!largest) return null;
  const second = breakdown[1];
  if (!second) return `全部条目来自 ${largest.label}。`;
  return `其中「${largest.label}」最多（${largest.count} 条，约占 ${largest.sharePercent}%），「${second.label}」次之（${second.count} 条）。`;
}

function buildHighlightsSentence(doc: DailyDocument): string | null {
  const leadHighlight = doc.highlights[0];
  if (!leadHighlight) return null;
  const sourceText = leadHighlight.sourceName ? `${leadHighlight.sourceName} 的` : "";
  return `今日要点共 ${doc.highlights.length} 条，排在首位的是${sourceText}「${leadHighlight.title}」。`;
}

/** 由结构化数据确定性生成的「本期总览」文本；没有可用内容时返回 null */
export function generateDailyOverview(doc: DailyDocument): string | null {
  if (doc.unknown) return null;
  const breakdown = buildDailyGroupBreakdown(doc);
  const breakdownTotal = breakdown.reduce((sum, row) => sum + row.count, 0);
  const totalItems = doc.itemCount ?? breakdownTotal;

  const sentences = [
    buildScaleSentence(doc, totalItems, breakdown.length),
    buildDistributionSentence(breakdown),
    buildHighlightsSentence(doc),
  ].filter((sentence): sentence is string => Boolean(sentence));

  return sentences.length > 0 ? sentences.join("") : null;
}

/** 总览卡最终使用的摘要（自带概要优先，其次结构化生成）；doc.unknown 时返回 null */
export function resolveDailyOverview(doc: DailyDocument | null): DailyOverview | null {
  if (!doc || doc.unknown) return null;
  const provided = doc.overview ? sanitizeOverviewText(doc.overview) : "";
  if (provided) return { text: provided, source: "overview" };
  const generated = generateDailyOverview(doc);
  return generated ? { text: generated, source: "generated" } : null;
}
