// 每日摘要：读 data/latest.json → 生成 docs/daily/YYYY-MM-DD.md（日期按 Asia/Shanghai）
// ENABLE_AI_SUMMARY=1/true 且 LLM_* 齐全时：逐条摘要（每组前 topPerGroup 条中缺摘要的）+ 今日概要，并回写 latest/归档
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { FeedItem, Group, LatestData, SourcesFile } from "./lib/types.ts";
import { loadSourcesFile } from "./lib/config.ts";
import { loadDotEnv, isEnabledFlag } from "./lib/env.ts";
import { dateStampShanghai, formatShanghaiDateTime } from "./lib/date.ts";
import { rankItems } from "./lib/heat.ts";
import {
  cleanSummaryText,
  escapeMarkdown,
  formatMarkdownTitleLink,
  truncateAtBoundary,
} from "./lib/text.ts";
import { readCachedSummary, readAiCache, writeAiCache, type AiCache } from "./lib/ai-cache.ts";
import {
  generateDailyOverview,
  generateItemSummaries,
  resolveLlmConfig,
  type OverviewGroupInput,
} from "./lib/ai-summary.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(projectRoot, "data");
const latestPath = join(dataDir, "latest.json");
const sourcesPath = join(projectRoot, "sources.yaml");
const aiCachePath = join(dataDir, "ai-cache.json");

const GROUP_ORDER: Group[] = ["github", "ai-news", "official", "papers", "newsletter", "cn"];
const GROUP_TITLES: Record<Group, string> = {
  github: "GitHub 热榜",
  "ai-news": "AI 新闻",
  official: "官方动态",
  papers: "论文",
  newsletter: "Newsletter",
  cn: "中文源",
};

const SUMMARY_MAX_CHARACTERS = 150;

function groupItemsByRanking(items: FeedItem[]): Map<Group, FeedItem[]> {
  const grouped = new Map<Group, FeedItem[]>();
  for (const group of GROUP_ORDER) {
    grouped.set(group, rankItems(items.filter((item) => item.group === group)));
  }
  return grouped;
}

/** 某组第 2 条：若与第 1 条同源，改取该组下一个不同源的条目；没有则保留原第 2 条 */
function pickSecondItem(items: FeedItem[], firstSourceId: string): FeedItem | null {
  if (items.length < 2) return null;
  if (items[1].sourceId !== firstSourceId) return items[1];
  return items.slice(2).find((item) => item.sourceId !== firstSourceId) ?? items[1];
}

/** 今日要点：每组按其排序取前 2 条，跨组拼接 */
function collectHighlights(grouped: Map<Group, FeedItem[]>): FeedItem[] {
  const highlights: FeedItem[] = [];
  for (const group of GROUP_ORDER) {
    const items = grouped.get(group) ?? [];
    if (items.length === 0) continue;
    const first = items[0];
    highlights.push(first);
    const second = pickSecondItem(items, first.sourceId);
    if (second) highlights.push(second);
  }
  return highlights;
}

function renderSummarySuffix(item: FeedItem): string {
  const summary = cleanSummaryText(item.summary);
  if (!summary) return "";
  return ` — ${escapeMarkdown(truncateAtBoundary(summary, SUMMARY_MAX_CHARACTERS))}`;
}

function renderHeatSuffix(item: FeedItem): string {
  const heatLabel = item.heatLabel?.trim();
  return heatLabel ? ` ${escapeMarkdown(heatLabel)}` : "";
}

function renderItemLine(item: FeedItem, index: number, sourceLabel: string): string {
  const titleLink = formatMarkdownTitleLink(item.title, item.url);
  return `${index + 1}. ${titleLink}${renderHeatSuffix(item)}${renderSummarySuffix(item)}（来源：${escapeMarkdown(sourceLabel)}）`;
}

function renderHighlightLine(item: FeedItem, sourceLabel: string): string {
  const titleLink = formatMarkdownTitleLink(item.title, item.url);
  return `- ${titleLink}${renderSummarySuffix(item)}（来源：${escapeMarkdown(sourceLabel)}）`;
}

function updateArchiveSummaries(archivePath: string, updatedItems: FeedItem[]): void {
  if (!existsSync(archivePath)) return;
  let archiveData: LatestData;
  try {
    archiveData = JSON.parse(readFileSync(archivePath, "utf8")) as LatestData;
  } catch {
    return;
  }
  if (!archiveData || !Array.isArray(archiveData.items)) return;
  const updatesById = new Map(updatedItems.map((item) => [item.id, item]));
  let changed = false;
  for (const archiveItem of archiveData.items) {
    const updated = updatesById.get(archiveItem.id);
    if (!updated) continue;
    if (archiveItem.summary !== updated.summary || archiveItem.summarySource !== updated.summarySource) {
      archiveItem.summary = updated.summary;
      archiveItem.summarySource = updated.summarySource;
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(archivePath, JSON.stringify(archiveData), "utf8");
    console.log(`AI 回填写回归档 ${archivePath}`);
  }
}

async function applyAiSummaries(
  data: LatestData,
  grouped: Map<Group, FeedItem[]>,
  configFile: SourcesFile,
  sourceLabels: Map<string, string>,
  stamp: string,
): Promise<string | null> {
  const topPerGroup = configFile.daily.topPerGroup;
  const aiSwitchOn = isEnabledFlag(process.env.ENABLE_AI_SUMMARY) && configFile.daily.aiSummary.enabled;
  if (!aiSwitchOn) return null;
  const llm = resolveLlmConfig();
  if (!llm) {
    console.warn("ENABLE_AI_SUMMARY 已开启但 LLM_BASE_URL/LLM_API_KEY/LLM_MODEL 不齐全，跳过 AI 摘要");
    return null;
  }

  const labelFor = (sourceId: string) => sourceLabels.get(sourceId) ?? sourceId;
  const cache: AiCache = readAiCache(aiCachePath);
  let cacheDirty = false;
  let dataChanged = false;

  const applyAiSummary = (item: FeedItem, summary: string) => {
    if (item.summary !== summary || item.summarySource !== "ai") {
      item.summary = summary;
      item.summarySource = "ai";
      dataChanged = true;
    }
  };
  const markFeedSummary = (item: FeedItem) => {
    // 已由 AI 生成且保留在条目上的摘要，不能在下一次运行被改标为 feed
    if (item.summarySource === "ai" && item.summary?.trim()) return;
    if (item.summarySource !== "feed") {
      item.summarySource = "feed";
      dataChanged = true;
    }
  };

  // 逐条摘要：每组按排序取前 topPerGroup 条，只对 summary 为空且缓存未命中的条目调用 LLM
  for (const group of GROUP_ORDER) {
    const groupTitle = GROUP_TITLES[group];
    const topItems = (grouped.get(group) ?? []).slice(0, topPerGroup);
    const pendingItems: FeedItem[] = [];
    for (const item of topItems) {
      const existingSummary = item.summary?.trim();
      if (existingSummary) {
        markFeedSummary(item);
        continue;
      }
      const cachedSummary = readCachedSummary(cache, item.id);
      if (cachedSummary) {
        applyAiSummary(item, cachedSummary);
        continue;
      }
      pendingItems.push(item);
    }
    if (pendingItems.length === 0) continue;

    const summaries = await generateItemSummaries(
      llm,
      pendingItems.map((item) => ({ title: item.title, sourceLabel: labelFor(item.sourceId) })),
    );
    if (!summaries) {
      console.warn(`AI 摘要 [${groupTitle}]: 生成失败，保留原文摘要/纯标题`);
      continue;
    }
    let generatedCount = 0;
    pendingItems.forEach((item, index) => {
      const summary = summaries[index]?.trim();
      if (!summary) return;
      applyAiSummary(item, summary);
      cache[item.id] = summary;
      cacheDirty = true;
      generatedCount += 1;
    });
    console.log(`AI 摘要 [${groupTitle}]: 新增 ${generatedCount} 条`);
  }

  // 今日概要：当天缓存优先，避免每小时重复计费
  let overviewText: string | null = null;
  const cachedOverview = cache.overview;
  if (cachedOverview && cachedOverview.date === stamp && typeof cachedOverview.text === "string" && cachedOverview.text.trim()) {
    overviewText = cachedOverview.text.trim();
    console.log("AI 今日概要：复用缓存");
  } else {
    const highlights = collectHighlights(grouped);
    const overviewInputs: OverviewGroupInput[] = [];
    for (const group of GROUP_ORDER) {
      const groupHighlights = highlights.filter((item) => item.group === group);
      if (groupHighlights.length === 0) continue;
      overviewInputs.push({
        groupTitle: GROUP_TITLES[group],
        titles: groupHighlights.map((item) => `${item.title}（${labelFor(item.sourceId)}）`),
      });
    }
    const overview = await generateDailyOverview(llm, overviewInputs);
    if (overview) {
      overviewText = overview;
      cache.overview = { date: stamp, text: overview };
      cacheDirty = true;
      console.log(`AI 今日概要：已生成（${Array.from(overview).length} 字）`);
    } else {
      console.warn("AI 今日概要生成失败，省略该节");
    }
  }

  if (cacheDirty) writeAiCache(aiCachePath, cache);

  // 回写 latest.json 与当天归档（只更新 summary/summarySource）
  if (dataChanged && existsSync(latestPath)) {
    writeFileSync(latestPath, JSON.stringify(data), "utf8");
    console.log(`AI 回填写回 ${latestPath}`);
    updateArchiveSummaries(join(dataDir, `${stamp}.json`), data.items);
  }

  return overviewText;
}

async function main() {
  loadDotEnv(projectRoot);
  const data = JSON.parse(readFileSync(latestPath, "utf8")) as LatestData;
  const configFile = loadSourcesFile(sourcesPath);
  const topPerGroup = configFile.daily.topPerGroup;
  const stamp = dateStampShanghai();
  const sourceLabels = new Map(configFile.sources.map((source) => [source.id, source.label]));
  const labelFor = (sourceId: string) => sourceLabels.get(sourceId) ?? sourceId;

  const grouped = groupItemsByRanking(data.items);

  let overviewText: string | null = null;
  try {
    overviewText = await applyAiSummaries(data, grouped, configFile, sourceLabels, stamp);
  } catch (error) {
    // AI 环节任何异常都不得中断日报生成
    console.warn(`AI 摘要环节异常，已跳过：${error instanceof Error ? error.message : String(error)}`);
  }

  const lines: string[] = [];
  lines.push(`# AI 日报 · ${stamp}`);
  lines.push("");
  const activeSourceCount = data.sources.filter((status) => (status.itemCount ?? 0) > 0).length;
  const fetchedAt = formatShanghaiDateTime(data.generatedAt);
  lines.push(
    `> 共 ${data.items.length} 条，来自 ${activeSourceCount} 个源 · 抓取于 ${fetchedAt}（UTC+8） · 由 ai-daily 自动生成`,
  );
  lines.push("");

  if (overviewText) {
    lines.push("## 今日概要");
    lines.push("");
    lines.push(escapeMarkdown(cleanSummaryText(overviewText)));
    lines.push("");
  }

  lines.push("## 🔥 今日要点");
  lines.push("");
  const highlights = collectHighlights(grouped);
  if (highlights.length === 0) {
    lines.push("（本轮无条目）");
  } else {
    for (const item of highlights) {
      lines.push(renderHighlightLine(item, labelFor(item.sourceId)));
    }
  }
  lines.push("");

  for (const group of GROUP_ORDER) {
    const items = grouped.get(group) ?? [];
    lines.push(`## ${GROUP_TITLES[group]}`);
    lines.push("");
    if (items.length === 0) {
      lines.push("（无条目）");
    } else {
      items.slice(0, topPerGroup).forEach((item, index) => {
        lines.push(renderItemLine(item, index, labelFor(item.sourceId)));
      });
    }
    lines.push("");
    lines.push(`> 本组共 ${items.length} 条，完整列表见站点 /group/${group}/`);
    lines.push("");
  }

  const outputDir = join(projectRoot, configFile.daily.outputDir);
  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, `${stamp}.md`);
  writeFileSync(outputPath, `${lines.join("\n").trimEnd()}\n`, "utf8");
  console.log(`写入 ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
