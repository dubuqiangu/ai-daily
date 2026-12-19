// 抓取编排：读 sources.yaml → 并发受控抓取 → 源内过滤 → URL 规范化 → 跨源去重 → per-source cap → heatScore → 失败回填 → 写盘
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { FeedItem, LatestData, SourceConfig, SourceStatus } from "./lib/types.ts";
import { loadSourcesFile, resolveSourceFilter } from "./lib/config.ts";
import { fetchSourceItems } from "./lib/sources.ts";
import { applyItemFilter } from "./lib/filter.ts";
import { applyPerSourceCap, countSourceContributions, mergeDuplicateSources, prepareItems } from "./lib/dedupe.ts";
import { computeHeatScores } from "./lib/heat.ts";
import { dateStampShanghai } from "./lib/date.ts";
import { loadDotEnv } from "./lib/env.ts";
import { isHttpUrl, makeItemId, normalizeUrl } from "./lib/url.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourcesPath = join(projectRoot, "sources.yaml");
const dataDir = join(projectRoot, "data");
const latestPath = join(dataDir, "latest.json");

const FETCH_CONCURRENCY = 5;

// 单源条目上限（条目过多的源会淹没其他源）
const PER_SOURCE_CAP: Record<string, number> = {
  "papers-cool": 30,
};

interface FetchOutcome {
  source: SourceConfig;
  ok: boolean;
  error?: string;
  rawItems: FeedItem[];
  fetchedCount: number;
}

interface StaleBackfillInfo {
  stale: boolean;
  count: number;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function fetchAllSources(sources: SourceConfig[]): Promise<FetchOutcome[]> {
  const outcomes: FetchOutcome[] = [];
  for (const sourceChunk of chunkArray(sources, FETCH_CONCURRENCY)) {
    const settled = await Promise.allSettled(sourceChunk.map((source) => fetchSourceItems(source)));
    settled.forEach((result, index) => {
      const source = sourceChunk[index];
      if (result.status === "fulfilled") {
        const rawItems = result.value;
        if (rawItems.length === 0) {
          outcomes.push({ source, ok: false, error: "0 items", rawItems: [], fetchedCount: 0 });
          console.warn(`[fail] ${source.id}: 0 items`);
          return;
        }
        outcomes.push({ source, ok: true, rawItems, fetchedCount: rawItems.length });
        console.log(`[ok] ${source.id}: ${rawItems.length} 条`);
        return;
      }
      const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
      outcomes.push({ source, ok: false, error: message, rawItems: [], fetchedCount: 0 });
      console.warn(`[fail] ${source.id}: ${message}`);
    });
  }
  return outcomes;
}

function readExistingLatest(): LatestData | null {
  if (!existsSync(latestPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(latestPath, "utf8")) as LatestData;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeFinalItem(item: FeedItem, cumulativeSourceIds: ReadonlySet<string>): FeedItem {
  const summary = item.summary?.trim() || null;
  return {
    id: item.id,
    title: item.title,
    url: item.url,
    sourceId: item.sourceId,
    group: item.group,
    heat: item.heat ?? null,
    heatLabel: item.heatLabel ?? null,
    // 累计型热度源不参与名次分（含 stale 回填）
    heatScore: cumulativeSourceIds.has(item.sourceId) ? null : (item.heatScore ?? null),
    matchedSources: item.matchedSources ?? [],
    publishedAt: item.publishedAt ?? null,
    summary,
    summarySource: item.summarySource ?? (summary ? "feed" : null),
  };
}

function buildStaleItem(
  previousItem: FeedItem,
  source: SourceConfig,
  normalizedUrl: string,
  cumulativeSourceIds: ReadonlySet<string>,
): FeedItem {
  const summary = previousItem.summary?.trim() || null;
  return normalizeFinalItem(
    {
      ...previousItem,
      id: previousItem.id || makeItemId(source.id, normalizedUrl),
      url: normalizedUrl,
      sourceId: source.id,
      group: previousItem.group ?? source.group,
      heatScore: previousItem.heatScore ?? null,
      matchedSources: previousItem.matchedSources ?? [],
      summary,
      summarySource: previousItem.summarySource ?? (summary ? "feed" : null),
    },
    cumulativeSourceIds,
  );
}

async function main() {
  loadDotEnv(projectRoot);
  const configFile = loadSourcesFile(sourcesPath);
  const enabledSources = configFile.sources.filter((source) => source.enabled);
  const cumulativeSourceIds = new Set(
    configFile.sources.filter((source) => source.heatMode === "cumulative").map((source) => source.id),
  );

  const outcomes = await fetchAllSources(enabledSources);

  // 源内过滤（在 adapter 之外统一应用）
  const filteredItems: FeedItem[] = [];
  for (const outcome of outcomes) {
    if (!outcome.ok) continue;
    const filterConfig = resolveSourceFilter(outcome.source, configFile.filterPresets);
    const keptItems = applyItemFilter(outcome.rawItems, filterConfig);
    if (keptItems.length !== outcome.rawItems.length) {
      console.log(`[filter] ${outcome.source.id}: ${outcome.rawItems.length} → ${keptItems.length} 条`);
    }
    filteredItems.push(...keptItems);
  }

  // 规范化 URL → 跨源去重合并 → 单源上限 → 计算 heatScore
  const preparedItems = prepareItems(filteredItems);
  const mergedItems = mergeDuplicateSources(preparedItems, cumulativeSourceIds);
  const cappedItems = applyPerSourceCap(mergedItems, PER_SOURCE_CAP);
  const scoredItems = computeHeatScores(cappedItems, cumulativeSourceIds);

  const failedOutcomes = outcomes.filter((outcome) => !outcome.ok);
  const successOutcomes = outcomes.filter((outcome) => outcome.ok);

  // 全部启用源都失败：不写 latest.json / 归档，保留旧文件，非零退出
  if (successOutcomes.length === 0) {
    console.error("所有启用源均失败，未写入 data/latest.json 与归档：");
    for (const outcome of failedOutcomes) {
      console.error(`  - ${outcome.source.id}: ${outcome.error ?? "unknown error"}`);
    }
    process.exitCode = 1;
    return;
  }

  const finalItems: FeedItem[] = [...scoredItems];
  const usedUrls = new Set(finalItems.map((item) => normalizeUrl(item.url)));
  const staleBackfills = new Map<string, StaleBackfillInfo>();

  if (failedOutcomes.length > 0) {
    const previousData = readExistingLatest();
    for (const outcome of failedOutcomes) {
      const previousItems = (previousData?.items ?? []).filter((item) => item.sourceId === outcome.source.id);
      let backfilledCount = 0;
      for (const previousItem of previousItems) {
        if (!previousItem.url || !isHttpUrl(previousItem.url)) continue;
        const normalizedUrl = normalizeUrl(previousItem.url);
        if (usedUrls.has(normalizedUrl)) continue;
        usedUrls.add(normalizedUrl);
        finalItems.push(buildStaleItem(previousItem, outcome.source, normalizedUrl, cumulativeSourceIds));
        backfilledCount += 1;
      }
      staleBackfills.set(outcome.source.id, { stale: backfilledCount > 0, count: backfilledCount });
      if (backfilledCount > 0) {
        console.warn(`[stale] ${outcome.source.id}: 抓取失败，沿用上一轮 ${backfilledCount} 条`);
      }
    }
  }

  const normalizedItems = finalItems.map((item) => normalizeFinalItem(item, cumulativeSourceIds));

  // itemCount 口径：该源在最终 items 中的归属贡献数（主来源命中 + matchedSources 命中）
  const itemCountBySource = countSourceContributions(normalizedItems);

  const statuses: SourceStatus[] = outcomes.map((outcome) => {
    const baseStatus = {
      id: outcome.source.id,
      label: outcome.source.label,
      group: outcome.source.group,
      site: outcome.source.site,
      enabled: outcome.source.enabled,
      ...(outcome.source.heatMode ? { heatMode: outcome.source.heatMode } : {}),
    };
    if (outcome.ok) {
      return {
        ...baseStatus,
        ok: true,
        itemCount: itemCountBySource.get(outcome.source.id) ?? 0,
        fetchedCount: outcome.fetchedCount,
      };
    }
    const error = outcome.error ?? "unknown error";
    const backfill = staleBackfills.get(outcome.source.id);
    if (backfill?.stale) {
      return {
        ...baseStatus,
        ok: false,
        stale: true,
        error,
        itemCount: itemCountBySource.get(outcome.source.id) ?? 0,
        fetchedCount: 0,
      };
    }
    return { ...baseStatus, ok: false, error, itemCount: 0, fetchedCount: 0 };
  });

  const data: LatestData = {
    generatedAt: new Date().toISOString(),
    sources: statuses,
    items: normalizedItems,
  };

  const serialized = JSON.stringify(data);
  writeFileSync(latestPath, serialized, "utf8");
  console.log(`写入 ${latestPath}：${data.items.length} 条 / ${statuses.length} 源`);

  // 每天成功抓取都覆盖写当天归档（Asia/Shanghai 日期）
  const archivePath = join(dataDir, `${dateStampShanghai()}.json`);
  writeFileSync(archivePath, serialized, "utf8");
  console.log(`写入每日归档 ${archivePath}`);

  const staleCount = statuses.filter((status) => status.stale).length;
  console.log(
    `完成：${successOutcomes.length} 源成功，${failedOutcomes.length} 源失败${staleCount ? `（其中 ${staleCount} 源沿用上一轮数据）` : ""}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
