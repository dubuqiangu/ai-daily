/**
 * 日报页的 meta description：今日概要优先，其次「共 N 条，来自 M 个源」，统一去换行并截到 ~150 字。
 */
import type { DailyDocument } from "./daily-document";
import { decodeHtmlEntities } from "./format";
import { clampText } from "./seo";

export const DAILY_DESCRIPTION_MAX_LENGTH = 150;

const FALLBACK_DESCRIPTION = "AI 日报每日摘要：聚合多源热度总览与今日要点。";

/** 日报描述（复用 clampText 的码点截断，去换行、压空白） */
export function buildDailyDescription(doc: DailyDocument | null): string {
  if (!doc) return FALLBACK_DESCRIPTION;

  const overview = doc.overview ? decodeHtmlEntities(doc.overview).replace(/\s+/g, " ").trim() : "";
  if (overview) return clampText(overview, DAILY_DESCRIPTION_MAX_LENGTH);

  if (doc.itemCount !== null && doc.sourceCount !== null) {
    return clampText(
      `AI 日报 ${doc.date}：共 ${doc.itemCount} 条，来自 ${doc.sourceCount} 个源。`,
      DAILY_DESCRIPTION_MAX_LENGTH,
    );
  }

  const statsLine = doc.statsLine ? decodeHtmlEntities(doc.statsLine).replace(/\s+/g, " ").trim() : "";
  if (statsLine) return clampText(statsLine, DAILY_DESCRIPTION_MAX_LENGTH);

  return FALLBACK_DESCRIPTION;
}
