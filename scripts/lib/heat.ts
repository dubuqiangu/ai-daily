// 热度评分与排序（纯函数）
import type { FeedItem } from "./types.ts";

export function publishedTime(item: FeedItem): number {
  if (!item.publishedAt) return 0;
  const parsed = Date.parse(item.publishedAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function compareText(first: string, second: string): number {
  if (first < second) return -1;
  if (first > second) return 1;
  return 0;
}

/**
 * 源内名次分：同源内按 heat 降序排名 r（1-based，heat 相同按 publishedAt 降序，再按 id 升序保证确定性），
 * heatScore = max(0, 100 - (r - 1) * 10)。无 heat 的条目 heatScore 显式为 null。
 * cumulativeSourceIds 中的源（累计型热度，如累计点击/被引）保留 heat/heatLabel 但 heatScore 一律 null，
 * 不参与名次分。返回新对象数组，不修改入参。
 */
export function computeHeatScores(items: FeedItem[], cumulativeSourceIds: ReadonlySet<string> = new Set()): FeedItem[] {
  const itemsBySource = new Map<string, FeedItem[]>();
  for (const item of items) {
    const list = itemsBySource.get(item.sourceId) ?? [];
    list.push(item);
    itemsBySource.set(item.sourceId, list);
  }

  const scoreByItem = new Map<FeedItem, number | null>();
  for (const [sourceId, sourceItems] of itemsBySource) {
    for (const item of sourceItems) {
      if (cumulativeSourceIds.has(sourceId) || item.heat == null) {
        scoreByItem.set(item, null);
      }
    }
    if (cumulativeSourceIds.has(sourceId)) continue;
    const rankedItems = sourceItems.filter((item) => item.heat != null);
    rankedItems.sort((first, second) => {
      const heatDiff = (second.heat as number) - (first.heat as number);
      if (heatDiff !== 0) return heatDiff;
      const dateDiff = publishedTime(second) - publishedTime(first);
      if (dateDiff !== 0) return dateDiff;
      return compareText(first.id, second.id);
    });
    rankedItems.forEach((item, index) => {
      const rank = index + 1;
      scoreByItem.set(item, Math.max(0, 100 - (rank - 1) * 10));
    });
  }

  return items.map((item) => ({
    ...item,
    heatScore: item.heat == null ? null : (scoreByItem.get(item) ?? null),
  }));
}

/** 跨源排序：heatScore 降序 → publishedAt 降序 → id；无 heatScore 的排在带分数条目之后，按 publishedAt 降序 */
export function compareByRanking(first: FeedItem, second: FeedItem): number {
  const firstHasScore = first.heatScore != null;
  const secondHasScore = second.heatScore != null;
  if (firstHasScore !== secondHasScore) return firstHasScore ? -1 : 1;
  if (firstHasScore && secondHasScore) {
    const scoreDiff = (second.heatScore as number) - (first.heatScore as number);
    if (scoreDiff !== 0) return scoreDiff;
  }
  const dateDiff = publishedTime(second) - publishedTime(first);
  if (dateDiff !== 0) return dateDiff;
  return compareText(first.id, second.id);
}

export function rankItems(items: FeedItem[]): FeedItem[] {
  return [...items].sort(compareByRanking);
}
