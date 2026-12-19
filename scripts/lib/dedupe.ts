// 跨源去重合并与单源条目上限（纯函数）
import type { FeedItem } from "./types.ts";
import { publishedTime } from "./heat.ts";
import { isHttpUrl, makeItemId, normalizeUrl } from "./url.ts";

/**
 * 规范化 URL、丢弃非法 URL，并重算 id = {sourceId}-{sha1(规范化 url) 前 8 位}。
 */
export function prepareItems(items: FeedItem[]): FeedItem[] {
  const prepared: FeedItem[] = [];
  for (const item of items) {
    if (!item.url || !isHttpUrl(item.url.trim())) continue;
    const normalizedUrl = normalizeUrl(item.url);
    if (!isHttpUrl(normalizedUrl)) continue;
    prepared.push({
      ...item,
      url: normalizedUrl,
      id: makeItemId(item.sourceId, normalizedUrl),
      matchedSources: [...new Set(item.matchedSources ?? [])].filter((sourceId) => sourceId !== item.sourceId),
    });
  }
  return prepared;
}

/**
 * 保留优先级：非累计源优先于累计源（累计型热度不可比，合并后按正常源的 heat 逻辑处理）；
 * 其余按原有规则：有 heat 优先；都有 heat 取更高；否则 publishedAt 较新者；仍相同保留先出现者。
 */
export function isPreferredOver(
  candidate: FeedItem,
  existing: FeedItem,
  cumulativeSourceIds: ReadonlySet<string> = new Set(),
): boolean {
  const candidateIsCumulative = cumulativeSourceIds.has(candidate.sourceId);
  const existingIsCumulative = cumulativeSourceIds.has(existing.sourceId);
  if (candidateIsCumulative !== existingIsCumulative) return existingIsCumulative;
  const candidateHasHeat = candidate.heat != null;
  const existingHasHeat = existing.heat != null;
  if (candidateHasHeat !== existingHasHeat) return candidateHasHeat;
  if (candidateHasHeat && existingHasHeat && candidate.heat !== existing.heat) {
    return (candidate.heat as number) > (existing.heat as number);
  }
  return publishedTime(candidate) > publishedTime(existing);
}

/**
 * 同规范化 URL 合并为一条：保留主来源条目，被合并来源写入 matchedSources（去重、不含主 sourceId）。
 */
export function mergeDuplicateSources(
  items: FeedItem[],
  cumulativeSourceIds: ReadonlySet<string> = new Set(),
): FeedItem[] {
  const byUrl = new Map<string, FeedItem>();
  for (const item of items) {
    if (!item.url || !isHttpUrl(item.url)) continue;
    const key = normalizeUrl(item.url);
    const existing = byUrl.get(key);
    if (!existing) {
      const initialSources = [...new Set(item.matchedSources ?? [])].filter((sourceId) => sourceId !== item.sourceId);
      byUrl.set(key, {
        ...item,
        url: key,
        id: makeItemId(item.sourceId, key),
        matchedSources: initialSources.sort(),
      });
      continue;
    }
    const candidateWins = isPreferredOver(item, existing, cumulativeSourceIds);
    const winner = candidateWins ? item : existing;
    const loser = candidateWins ? existing : item;
    const mergedSources = new Set<string>([
      ...(winner.matchedSources ?? []),
      ...(loser.matchedSources ?? []),
      loser.sourceId,
    ]);
    mergedSources.delete(winner.sourceId);
    byUrl.set(key, {
      ...winner,
      url: key,
      id: makeItemId(winner.sourceId, key),
      matchedSources: [...mergedSources].sort(),
    });
  }
  return [...byUrl.values()];
}

/**
 * 各源在最终 items[] 中的归属贡献数：主来源 sourceId 命中计 1，matchedSources 命中再计 1。
 * 跨源去重后，被合并来源仍有贡献（不再出现“抓到了但 itemCount=0”的假坏数据）；
 * 因此 sum(itemCount) 可以大于 items.length。
 */
export function countSourceContributions(items: FeedItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  const addCount = (sourceId: string) => {
    counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
  };
  for (const item of items) {
    addCount(item.sourceId);
    for (const matchedSourceId of item.matchedSources ?? []) {
      addCount(matchedSourceId);
    }
  }
  return counts;
}

/** 单源条目上限：超出时按 publishedAt 降序（再按 id 升序）截断 */
export function applyPerSourceCap(items: FeedItem[], capBySourceId: Record<string, number>): FeedItem[] {
  const itemsBySource = new Map<string, FeedItem[]>();
  for (const item of items) {
    const list = itemsBySource.get(item.sourceId) ?? [];
    list.push(item);
    itemsBySource.set(item.sourceId, list);
  }
  const kept: FeedItem[] = [];
  for (const [sourceId, sourceItems] of itemsBySource) {
    const cap = capBySourceId[sourceId];
    if (!cap || sourceItems.length <= cap) {
      kept.push(...sourceItems);
      continue;
    }
    const sortedItems = [...sourceItems].sort((first, second) => {
      const dateDiff = publishedTime(second) - publishedTime(first);
      if (dateDiff !== 0) return dateDiff;
      return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
    });
    kept.push(...sortedItems.slice(0, cap));
  }
  return kept;
}
