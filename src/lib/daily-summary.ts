/// <reference types="astro/client" />
/**
 * 总览页「今日日报」卡片用的精简摘要：只取最新一期日报的统计行、今日概要与前 3 条要点。
 * 解析逻辑统一在 daily-document.ts，这里只做裁剪。
 */
import { dailyDates, loadDailyMarkdown } from "./daily-docs";
import { parseDailyDocument, unescapeMarkdown } from "./daily-document";

export { unescapeMarkdown };

export interface DailyHighlight {
  title: string;
  url: string;
  summary: string | null;
  source: string | null;
  /** 回填到 feed 后的 sourceId（用于跳官网）；未匹配时为 null */
  sourceId: string | null;
}

export interface DailyDigest {
  /** YYYY-MM-DD（取自文件名） */
  date: string;
  /** 「共 N 条，来自 M 个源」统计行 */
  statsLine: string | null;
  /** ## 今日概要 的纯文本（无该节时为 null） */
  overview: string | null;
  highlights: DailyHighlight[];
}

/** 最新一期日报摘要；docs/daily 为空时返回 null（卡片不渲染） */
export async function latestDailyDigest(): Promise<DailyDigest | null> {
  const latestDate = dailyDates[0];
  if (!latestDate) return null;
  const markdown = await loadDailyMarkdown(latestDate);
  if (!markdown) return null;
  const document = parseDailyDocument(latestDate, markdown);
  return {
    date: latestDate,
    statsLine: document.statsLine,
    overview: document.overview,
    highlights: document.highlights.slice(0, 3).map((highlight) => ({
      title: highlight.title,
      url: highlight.url,
      summary: highlight.summary,
      source: highlight.sourceName,
      sourceId: highlight.sourceId,
    })),
  };
}
