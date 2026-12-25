// 诊断脚本：检查 data/latest.json 健康度（源状态、URL 合法性、热度覆盖、host 分布、每日 MD）
// 用法：npm run diagnose           默认始终退出 0，只打印 WARN
//       npm run diagnose -- --strict  有 WARN 时退出 1（需要门禁时再用）
//       npm run diagnose -- --summary 额外输出 GitHub Flavored Markdown 摘要（GITHUB_STEP_SUMMARY 已设置时追加写入该文件）
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const latestPath = join(projectRoot, "data", "latest.json");
const sourcesConfigPath = join(projectRoot, "sources.yaml");
const strictMode = process.argv.includes("--strict");
const summaryMode = process.argv.includes("--summary");

function shanghaiDateStamp(now = new Date()) {
  // en-CA 的日期格式正好是 YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(now);
}

function escapeMarkdownTableCell(value) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

function truncateText(value, maxCharacters = 120) {
  const characters = Array.from(String(value ?? "").replace(/\s+/g, " ").trim());
  if (characters.length <= maxCharacters) return characters.join("");
  return `${characters.slice(0, maxCharacters - 1).join("")}…`;
}

/** 生成 GitHub Flavored Markdown 健康摘要（纯函数，供 --summary 与测试使用） */
export function buildMarkdownSummary(report) {
  const lines = [];
  lines.push("## ai-daily 数据健康摘要");
  lines.push("");
  lines.push(`- generatedAt: \`${report.generatedAt ?? "(缺失)"}\``);
  lines.push(`- 总条目: ${report.itemsCount}`);
  lines.push(
    `- 源数量: ${report.sourcesCount}（ok=${report.statusCounts.ok} / stale=${report.statusCounts.stale} / fail=${report.statusCounts.fail}）`,
  );
  lines.push(
    `- 每日 MD（数据日期 Asia/Shanghai ${report.dataStamp}）: \`${report.dailyMdRelative}\` ${report.dailyMdExists ? "存在" : "缺失"}`,
  );
  lines.push(`- 无 URL 条目: ${report.urlCounts.empty}`);
  lines.push(
    `- 非法或非 http(s) URL 条目: ${report.urlCounts.invalid + report.urlCounts["non-http"]}（解析失败=${report.urlCounts.invalid}，非 http=${report.urlCounts["non-http"]}）`,
  );
  const heatNonNullCount = report.itemsCount - report.heatNullCount;
  const heatCoveragePercent = report.itemsCount > 0 ? Math.round((heatNonNullCount / report.itemsCount) * 100) : 0;
  lines.push(
    `- 热度覆盖: heat 非空 ${heatNonNullCount}/${report.itemsCount}（${heatCoveragePercent}%）；heatScore 非空 ${report.heatScoreNonNullCount}/${report.itemsCount}`,
  );
  lines.push(`- 跨源合并条目（matchedSources 非空）: ${report.matchedCount}`);
  lines.push(`- 摘要来源: feed=${report.feedSummaryCount} / ai=${report.aiSummaryCount}`);
  lines.push("");
  lines.push("### 源状态");
  lines.push("");
  lines.push("| 源 | 状态 | 条目数 | 说明 |");
  lines.push("| --- | --- | ---: | --- |");
  for (const entry of report.sourceEntries) {
    const note = entry.error ? truncateText(entry.error, 120) : "-";
    lines.push(`| ${escapeMarkdownTableCell(entry.id)} | ${entry.status} | ${entry.itemCount} | ${escapeMarkdownTableCell(note)} |`);
  }
  lines.push("");
  lines.push("### 分组条目");
  lines.push("");
  lines.push("| 分组 | 总条目 | 有 heat | 有 heatScore |");
  lines.push("| --- | ---: | ---: | ---: |");
  for (const [groupKey, groupStat] of Object.entries(report.groupStats)) {
    lines.push(
      `| ${escapeMarkdownTableCell(groupKey)} | ${groupStat.total} | ${groupStat.withHeat} | ${groupStat.withHeatScore} |`,
    );
  }
  lines.push("");
  lines.push("### 告警");
  lines.push("");
  if (report.warnings.length === 0) {
    lines.push("无告警");
  } else {
    for (const warning of report.warnings) lines.push(`- ${String(warning).replace(/\r?\n/g, " ")}`);
  }
  lines.push("");
  return lines.join("\n");
}

function classifyUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return { kind: "empty", host: null };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { kind: "invalid", host: null };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { kind: "non-http", host: null };
  }
  return { kind: "ok", host: parsed.host.toLowerCase() };
}

function tryParseHost(rawUrl) {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return null;
  }
}

function loadSourcesConfig() {
  try {
    return parseYaml(readFileSync(sourcesConfigPath, "utf8"));
  } catch {
    return null;
  }
}

function buildSourceLabelMap(sources) {
  const labelById = new Map();
  for (const source of sources) {
    labelById.set(source.id, source.label ?? source.id);
  }
  return labelById;
}

function sourceStatusLabel(sourceEntry) {
  if (sourceEntry.ok) return "ok";
  if (sourceEntry.stale) return "stale";
  return "fail";
}

/** 归属贡献数：主来源 sourceId 命中 + matchedSources 命中（合并条目对双方都计入） */
function buildContributionCounts(items) {
  const counts = new Map();
  const addCount = (sourceId) => {
    if (!sourceId) return;
    counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
  };
  for (const item of items) {
    addCount(item.sourceId);
    for (const matchedSourceId of item.matchedSources ?? []) addCount(matchedSourceId);
  }
  return counts;
}

function stripWww(host) {
  return host.replace(/^www\./, "");
}

// 聚合站自链接才是异常：条目应指向原文而非聚合站自身页面；
// RSS 发布方（MarkTechPost / 量子位 / AIBase 等）链向自家域名是正常原文链接。
const AGGREGATOR_SOURCE_IDS = new Set(["techmeme", "aihot", "trendshift"]);

function printSourceTable(sourceEntries, itemsBySource, contributionCounts, labelById, warnings) {
  console.log("\n== 源明细 ==");
  console.log(
    ["sourceId", "label", "status", "itemCount", "contributed", "primary", "withHeat", "withHeatScore", "sample hosts"].join(" | "),
  );
  console.log("-".repeat(150));

  for (const sourceEntry of sourceEntries) {
    const primaryItems = itemsBySource.get(sourceEntry.id) ?? [];
    const contributed = contributionCounts.get(sourceEntry.id) ?? 0;
    const withHeat = primaryItems.filter((item) => item.heat != null).length;
    const withHeatScore = primaryItems.filter((item) => item.heatScore != null).length;
    const sampleHosts = [
      ...new Set(
        primaryItems
          .slice(0, 3)
          .map((item) => classifyUrl(item.url).host)
          .filter((host) => host !== null),
      ),
    ].join(", ");
    const status = sourceStatusLabel(sourceEntry);

    console.log(
      [
        sourceEntry.id,
        labelById.get(sourceEntry.id) ?? sourceEntry.id,
        status,
        String(sourceEntry.itemCount ?? contributed),
        String(contributed),
        String(primaryItems.length),
        String(withHeat),
        String(withHeatScore),
        sampleHosts || "-",
      ].join(" | "),
    );

    if (status !== "ok") {
      warnings.push(`源 ${sourceEntry.id} 状态为 ${status}${sourceEntry.error ? `：${sourceEntry.error}` : ""}`);
    }
    if (status === "ok" && contributed === 0) {
      warnings.push(`源 ${sourceEntry.id} 标记 ok 但 items 中没有任何条目归属于它（主来源与 matchedSources 均未命中）`);
    }
  }
}

function main() {
  if (!existsSync(latestPath)) {
    console.error(`找不到数据文件：${latestPath}`);
    process.exit(1);
  }
  let data;
  try {
    data = JSON.parse(readFileSync(latestPath, "utf8"));
  } catch (error) {
    console.error(`解析 ${latestPath} 失败：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }

  const warnings = [];
  const sources = Array.isArray(data.sources) ? data.sources : [];
  const items = Array.isArray(data.items) ? data.items : [];
  if (!Array.isArray(data.sources)) warnings.push("latest.json 缺少 sources 数组");
  if (!Array.isArray(data.items)) warnings.push("latest.json 缺少 items 数组");

  const labelById = buildSourceLabelMap(sources);
  const itemsBySource = new Map();
  for (const item of items) {
    const sourceKey = item.sourceId ?? "(missing)";
    if (!itemsBySource.has(sourceKey)) itemsBySource.set(sourceKey, []);
    itemsBySource.get(sourceKey).push(item);
  }
  const contributionCounts = buildContributionCounts(items);
  const sumItemCount = sources.reduce((total, sourceEntry) => total + (Number(sourceEntry.itemCount) || 0), 0);

  const urlCounts = { empty: 0, invalid: 0, "non-http": 0, ok: 0 };
  const hostCounts = new Map();
  let heatNullCount = 0;
  let heatScoreNonNullCount = 0;
  for (const item of items) {
    const { kind, host } = classifyUrl(item.url);
    urlCounts[kind] += 1;
    if (host) hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
    if (item.heat == null) heatNullCount += 1;
    if (item.heatScore != null) heatScoreNonNullCount += 1;
  }

  const statusCounts = { ok: 0, stale: 0, fail: 0 };
  for (const sourceEntry of sources) {
    statusCounts[sourceStatusLabel(sourceEntry)] += 1;
  }

  // 按数据自身的抓取时间（Asia/Shanghai 日期）找对应的每日 MD，避免跨日窗口误报
  const generatedAtMs = Date.parse(data.generatedAt ?? "");
  const dataStamp = Number.isNaN(generatedAtMs) ? shanghaiDateStamp() : shanghaiDateStamp(new Date(generatedAtMs));
  const dailyMdRelative = `docs/daily/${dataStamp}.md`;
  const dailyMdExists = existsSync(join(projectRoot, dailyMdRelative));

  console.log("== ai-daily 诊断 ==");
  console.log(`数据文件: data/latest.json`);
  console.log(`generatedAt: ${data.generatedAt ?? "(缺失)"}`);
  console.log(`总条目: ${items.length}`);
  console.log(`源数量: ${sources.length}（ok=${statusCounts.ok} / stale=${statusCounts.stale} / fail=${statusCounts.fail}）`);
  console.log(`源 itemCount 合计: ${sumItemCount}（归属贡献数，含 matchedSources；可大于总条目 ${items.length}）`);
  console.log(`无 URL 条目: ${urlCounts.empty}`);
  console.log(`非法或非 http(s) URL 条目: ${urlCounts.invalid + urlCounts["non-http"]}（解析失败=${urlCounts.invalid}，非 http=${urlCounts["non-http"]}）`);
  console.log(`heat 为 null 条目: ${heatNullCount}（${items.length ? Math.round((heatNullCount / items.length) * 100) : 0}%）`);
  console.log(`每日 MD（数据日期 Asia/Shanghai ${dataStamp}）: ${dailyMdRelative} ${dailyMdExists ? "存在" : "缺失"}`);

  if (urlCounts.empty > 0) warnings.push(`有 ${urlCounts.empty} 条条目缺少 URL`);
  if (urlCounts.invalid + urlCounts["non-http"] > 0) {
    warnings.push(`有 ${urlCounts.invalid + urlCounts["non-http"]} 条条目的 URL 非法或不是 http(s)`);
  }
  if (!dailyMdExists) warnings.push(`数据日期对应的每日 MD 不存在：${dailyMdRelative}（data 更新后未跑 npm run daily？）`);

  printSourceTable(sources, itemsBySource, contributionCounts, labelById, warnings);
  console.log(
    "口径：itemCount = 归属贡献数（主来源 sourceId 命中 + 其余条目 matchedSources 命中，合并条目对双方都计入；sum 可大于 items.length）；" +
      "contributed = 按当前 items 重算的贡献数；primary = sourceId 直接命中的条目数（withHeat/withHeatScore/sample hosts 均按 primary 统计）。",
  );

  // 每组统计（回答"空榜单"）
  console.log("\n== group stats ==");
  const groupStats = {};
  const summaryGroupStats = {};
  const GROUP_ORDER = ["github", "ai-news", "official", "papers", "newsletter", "cn"];
  for (const item of items) {
    const groupKey = item.group ?? "(missing)";
    groupStats[groupKey] ??= { total: 0, withHeat: 0 };
    groupStats[groupKey].total += 1;
    if (item.heat != null) groupStats[groupKey].withHeat += 1;
    summaryGroupStats[groupKey] ??= { total: 0, withHeat: 0, withHeatScore: 0 };
    summaryGroupStats[groupKey].total += 1;
    if (item.heat != null) summaryGroupStats[groupKey].withHeat += 1;
    if (item.heatScore != null) summaryGroupStats[groupKey].withHeatScore += 1;
  }
  console.log(JSON.stringify(groupStats, null, 2));

  // host 分布 top 15
  console.log("\n== host 分布 top 15 ==");
  const topHosts = [...hostCounts.entries()]
    .sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]))
    .slice(0, 15);
  if (topHosts.length === 0) {
    console.log("（没有合法的 http(s) URL）");
  } else {
    const maxCount = topHosts[0][1];
    for (const [host, count] of topHosts) {
      const barLength = Math.max(1, Math.round((count / maxCount) * 30));
      console.log(`${host.padEnd(36)} ${String(count).padStart(5)} ${"#".repeat(barLength)}`);
    }
  }

  // 源域名直链统计：条目 url host == 该源配置的 url host。
  // RSS 发布方链向自家域名是正常的原文链接；只对聚合类源（Techmeme/AIHOT/Trendshift）自链报 WARN。
  const sourcesConfig = loadSourcesConfig();
  if (sourcesConfig && Array.isArray(sourcesConfig.sources)) {
    console.log("\n== 源域名直链统计（RSS 发布方链向自家站点属正常，主要排查聚合站 Techmeme/AIHOT/Trendshift 是否链接回自身页面） ==");
    // github-trending 的源 url 就是 github.com，条目指向具体仓库本身就是原文，不列入
    const originalLinkHostsThatAreFine = new Set(["github-trending"]);
    let printedAny = false;
    for (const sourceConfig of sourcesConfig.sources) {
      const sourceHost = tryParseHost(sourceConfig.url);
      const sourceItems = itemsBySource.get(sourceConfig.id) ?? [];
      if (!sourceHost || sourceItems.length === 0 || originalLinkHostsThatAreFine.has(sourceConfig.id)) continue;
      const normalizedSourceHost = stripWww(sourceHost);
      const selfLinkCount = sourceItems.filter((item) => {
        const itemHost = classifyUrl(item.url).host;
        return itemHost !== null && stripWww(itemHost) === normalizedSourceHost;
      }).length;
      const isAggregator = AGGREGATOR_SOURCE_IDS.has(sourceConfig.id);
      const sourceLabel = labelById.get(sourceConfig.id) ?? sourceConfig.label ?? sourceConfig.id;
      const note = selfLinkCount === 0 ? "" : isAggregator ? "  <-- 聚合站自链，需关注" : "（发布方自有域名，正常）";
      console.log(`${sourceConfig.id} (${sourceLabel}): ${selfLinkCount}/${sourceItems.length} 条直链源域名${note}`);
      if (isAggregator && selfLinkCount > 0) {
        warnings.push(`聚合站 ${sourceConfig.id} 有 ${selfLinkCount}/${sourceItems.length} 条链接指向自身域名（应指向原文）`);
      }
      printedAny = true;
    }
    if (!printedAny) console.log("（无）");
  }

  // AI 摘要覆盖情况（信息性输出，不计入 WARN）
  const aiSummaryCount = items.filter((item) => item.summarySource === "ai").length;
  const feedSummaryCount = items.filter((item) => item.summarySource === "feed").length;
  const matchedCount = items.filter((item) => Array.isArray(item.matchedSources) && item.matchedSources.length > 0).length;
  console.log("\n== 其它 ==");
  console.log(`摘要来源: feed=${feedSummaryCount} / ai=${aiSummaryCount}`);
  console.log(`跨源合并条目（matchedSources 非空）: ${matchedCount}`);

  if (warnings.length > 0) {
    console.log("\n== WARN ==");
    for (const warning of warnings) console.log(`WARN: ${warning}`);
    if (strictMode) {
      console.log("--strict 模式：存在 WARN，退出码 1");
      process.exitCode = 1;
    }
  } else {
    console.log("\n未发现问题。");
  }

  if (summaryMode) {
    const orderedGroupKeys = [
      ...GROUP_ORDER.filter((groupKey) => groupKey in summaryGroupStats),
      ...Object.keys(summaryGroupStats).filter((groupKey) => !GROUP_ORDER.includes(groupKey)),
    ];
    const orderedGroupStats = {};
    for (const groupKey of orderedGroupKeys) orderedGroupStats[groupKey] = summaryGroupStats[groupKey];

    const markdown = buildMarkdownSummary({
      generatedAt: data.generatedAt ?? null,
      dataStamp,
      dailyMdRelative,
      dailyMdExists,
      itemsCount: items.length,
      sourcesCount: sources.length,
      statusCounts,
      urlCounts,
      heatNullCount,
      heatScoreNonNullCount,
      matchedCount,
      feedSummaryCount,
      aiSummaryCount,
      groupStats: orderedGroupStats,
      sourceEntries: sources.map((sourceEntry) => ({
        id: sourceEntry.id ?? "(missing)",
        status: sourceStatusLabel(sourceEntry),
        itemCount: Number(sourceEntry.itemCount ?? contributionCounts.get(sourceEntry.id) ?? 0),
        error: typeof sourceEntry.error === "string" ? sourceEntry.error : null,
      })),
      warnings,
    });

    const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
    if (stepSummaryPath) {
      appendFileSync(stepSummaryPath, `${markdown}\n`, "utf8");
      console.log(`\n== GitHub Step Summary ==\n已追加写入 ${stepSummaryPath}`);
    } else {
      console.log(`\n${markdown}`);
    }
  }
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) main();
