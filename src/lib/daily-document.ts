/// <reference types="astro/client" />
/**
 * 把 docs/daily/*.md 解析成结构化日报，供 /daily/ 与 /daily/[date]/ 渲染。
 * 契约格式（数据 lane 保证结构 / 标题 / 行格式稳定）：
 *   # AI 日报 · 2026-12-19
 *   > 共 N 条，来自 M 个源 · 抓取于 2026-12-19 23:56（UTC+8） · 由 ai-daily 自动生成
 *   ## 今日概要
 *   （一段 80-200 字全局概要，可选）
 *   ## 🔥 今日要点
 *   - **[标题](url)** — 摘要（来源：X）
 *   ## GitHub 热榜
 *   1. **[标题](url)** 热量文案 — 摘要（来源：X）
 *   > 本组共 N 条，完整列表见站点 /group/<id>/
 *
 * 条目会用当日 feed.items 按归一化 URL 回填 sourceId / group / publishedAt / matchedSources。
 * 遇到无法识别的结构不报错：标记 unknown=true，由页面回退到原始 Markdown 渲染（不白屏）。
 */
import { GROUPS, feed, sourceLabel, sourcesById } from "./data";
import { decodeHtmlEntities, heatText } from "./format";
import type { FeedItem, GroupId } from "./types";
import { normalizeUrl } from "./url";

export interface DailyEntry {
  title: string;
  url: string;
  summary: string | null;
  /** Markdown 里（来源：X）给出的源显示名；回填后回退到 feed 的 label */
  sourceName: string | null;
  sourceId: string | null;
  group: GroupId | null;
  /** 展示用热度文案（如 +1319 stars today / 767↑ / 累计点击 10802） */
  heatLabel: string | null;
  /** 源内名次分；null 表示不参与名次分（累计型或无热度） */
  heatScore: number | null;
  publishedAt: string | null;
  matchedSources: string[];
  /** 是否在 feed.items 里匹配到了条目（决定能否展示时间 / 实时榜标签） */
  matchedFeed: boolean;
}

export interface DailyGroupSection {
  heading: string;
  groupId: GroupId | null;
  groupLabel: string | null;
  entries: DailyEntry[];
  /** 组尾「本组共 N 条」的 N（该组当日总条数） */
  totalCount: number | null;
  groupHref: string | null;
}

export interface DailyDocument {
  date: string;
  title: string | null;
  /** 完整统计行（保留原始文案） */
  statsLine: string | null;
  itemCount: number | null;
  sourceCount: number | null;
  /** 「抓取于 2026-12-19 23:56」里的时间文本 */
  generatedText: string | null;
  overview: string | null;
  highlights: DailyEntry[];
  sections: DailyGroupSection[];
  /** 结构无法识别，需回退到原始 Markdown 渲染 */
  unknown: boolean;
}

/** 还原 Markdown 反斜杠转义：`\[` `\]` `\*` `\\` 等 → 字面字符；再还原 RSS 残留的常见 HTML 实体（如 `&amp;`） */
export function unescapeMarkdown(text: string): string {
  return decodeHtmlEntities(text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|&])/g, "$1"));
}

/* ---------- feed 回填索引（每次构建只建一次） ---------- */

const itemByUrl = new Map<string, FeedItem>();
for (const item of feed.items) {
  const key = normalizeUrl(item.url);
  const existing = itemByUrl.get(key);
  if (!existing) {
    itemByUrl.set(key, item);
  } else if (typeof existing.heatScore !== "number" && typeof item.heatScore === "number") {
    // 同一链接被多个源收录时优先取带名次分的条目
    itemByUrl.set(key, item);
  }
}

const sourceIdByLabel = new Map<string, string>();
for (const source of feed.sources) {
  sourceIdByLabel.set(source.label.toLowerCase(), source.id);
  sourceIdByLabel.set(source.id.toLowerCase(), source.id);
}

function resolveSourceId(sourceName: string | null): string | null {
  if (!sourceName) return null;
  const direct = sourceIdByLabel.get(sourceName.toLowerCase());
  if (direct) return direct;
  // 「机器之心（知乎专栏镜像）」这类带括号说明的标签：去掉括号部分再匹配
  const withoutParens = sourceName.replace(/[（(].*$/, "").trim().toLowerCase();
  return sourceIdByLabel.get(withoutParens) ?? null;
}

const GROUP_ALIASES: { id: GroupId; keywords: string[] }[] = [
  { id: "github", keywords: ["github", "github热榜"] },
  { id: "ai-news", keywords: ["ai新闻", "ainews"] },
  { id: "official", keywords: ["官方动态", "厂商官方", "官方"] },
  { id: "papers", keywords: ["论文", "papers"] },
  { id: "newsletter", keywords: ["newsletter"] },
  { id: "cn", keywords: ["中文源", "中文"] },
];

function matchGroupIdByHeading(heading: string): GroupId | null {
  const normalized = heading
    .toLowerCase()
    .replace(/[\s\u{1f300}-\u{1faff}\ufe0f]/gu, "")
    .trim();
  for (const alias of GROUP_ALIASES) {
    if (alias.keywords.some((keyword) => normalized === keyword || normalized.includes(keyword))) {
      return alias.id;
    }
  }
  return null;
}

/* ---------- 行解析 ---------- */

const NUMBERED_LINE = /^\s*\d+\.\s+\*\*\[((?:\\.|[^\\\]])+)\]\(((?:\\.|[^\\\s)])+)\)\*\*\s*(.*)$/;
const BULLET_LINE = /^\s*[-*]\s+\*\*\[((?:\\.|[^\\\]])+)\]\(((?:\\.|[^\\\s)])+)\)\*\*\s*(.*)$/;
const SOURCE_SUFFIX = /(?:（来源：(.+)）|\(来源：(.+)\))\s*$/;
const GROUP_TOTAL_LINE = /^>\s*本组共\s*(\d+)\s*条/;
const GROUP_LINK = /\/group\/([a-z-]+)\//;
const STATS_LINE = /^>\s*(共\s*\d+\s*条.*)$/;
const STATS_COUNTS = /共\s*(\d+)\s*条[，,]\s*来自\s*(\d+)\s*个源/;
const STATS_TIME = /抓取于\s*([^·（]+)/;

/** 解析条目尾部：`[热量文案] — 摘要（来源：X）` */
function parseEntryTail(rawTail: string): {
  sourceName: string | null;
  heatLabel: string | null;
  summary: string | null;
} {
  let body = rawTail.trim();
  let sourceName: string | null = null;
  const sourceMatch = SOURCE_SUFFIX.exec(body);
  if (sourceMatch) {
    sourceName = unescapeMarkdown((sourceMatch[1] ?? sourceMatch[2] ?? "").trim());
    body = body.slice(0, sourceMatch.index).trim();
  }
  let heatLabel: string | null = null;
  let summary: string | null = null;
  // 没有热量文案时，摘要前面可能直接是「— 摘要」或「– 摘要」
  const summaryLead = /^[—–-]+\s*/;
  if (summaryLead.test(body)) {
    summary = body.replace(summaryLead, "").trim() || null;
  } else {
    const dashIndex = body.indexOf(" — ");
    if (dashIndex >= 0) {
      heatLabel = body.slice(0, dashIndex).trim() || null;
      summary = body.slice(dashIndex + 3).trim() || null;
    } else if (body) {
      heatLabel = body;
    }
  }
  return {
    sourceName: sourceName || null,
    heatLabel: heatLabel ? unescapeMarkdown(heatLabel) : null,
    summary: summary ? unescapeMarkdown(summary) : null,
  };
}

function buildEntry(rawTitle: string, rawUrl: string, rawTail: string, sectionGroup: GroupId | null): DailyEntry {
  const title = unescapeMarkdown(rawTitle.trim());
  const url = unescapeMarkdown(rawUrl.trim());
  const tail = parseEntryTail(rawTail);
  const item = itemByUrl.get(normalizeUrl(url));

  let sourceId: string | null = item?.sourceId ?? null;
  if (!sourceId) sourceId = resolveSourceId(tail.sourceName);
  const source = sourceId ? sourcesById.get(sourceId) : undefined;

  return {
    title,
    url,
    summary: tail.summary ?? item?.summary ?? null,
    sourceName: tail.sourceName ?? (sourceId ? sourceLabel(sourceId) : null),
    sourceId,
    group: item?.group ?? source?.group ?? sectionGroup,
    heatLabel: (item ? heatText(item) : null) ?? tail.heatLabel,
    heatScore: typeof item?.heatScore === "number" ? item.heatScore : null,
    publishedAt: item?.publishedAt ?? null,
    matchedSources: (item?.matchedSources ?? []).filter(Boolean),
    matchedFeed: Boolean(item),
  };
}

function cleanHeading(heading: string): string {
  return heading.replace(/^[^\p{L}\p{N}]+/u, "").trim() || heading;
}

/* ---------- 主解析 ---------- */

export function parseDailyDocument(date: string, markdown: string): DailyDocument {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");

  let title: string | null = null;
  let statsLine: string | null = null;
  const overviewLines: string[] = [];
  const highlights: DailyEntry[] = [];
  const sections: DailyGroupSection[] = [];
  let currentSection: DailyGroupSection | null = null;
  let mode: "none" | "overview" | "highlights" | "section" = "none";

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    const trimmed = line.trim();

    if (trimmed.startsWith("## ")) {
      const heading = trimmed.slice(3).trim();
      if (/今日概要/.test(heading)) {
        mode = "overview";
        currentSection = null;
      } else if (/今日要点/.test(heading)) {
        mode = "highlights";
        currentSection = null;
      } else {
        const groupId = matchGroupIdByHeading(heading);
        currentSection = {
          heading: cleanHeading(heading),
          groupId,
          groupLabel: GROUPS.find((group) => group.id === groupId)?.label ?? null,
          entries: [],
          totalCount: null,
          groupHref: groupId ? `/group/${groupId}/` : null,
        };
        sections.push(currentSection);
        mode = "section";
      }
      continue;
    }

    if (mode === "overview") {
      overviewLines.push(trimmed);
      continue;
    }

    if (trimmed === "") continue;

    if (trimmed.startsWith("# ") && !title) {
      title = trimmed.slice(2).trim();
      continue;
    }

    if (!statsLine) {
      const statsMatch = STATS_LINE.exec(trimmed);
      if (statsMatch) {
        statsLine = statsMatch[1].trim();
        continue;
      }
    }

    if (currentSection) {
      const totalMatch = GROUP_TOTAL_LINE.exec(trimmed);
      if (totalMatch) {
        currentSection.totalCount = Number(totalMatch[1]);
        const linkMatch = GROUP_LINK.exec(trimmed);
        if (linkMatch) {
          currentSection.groupHref = `/group/${linkMatch[1]}/`;
          if (!currentSection.groupId) {
            const linkedGroup = GROUPS.find((group) => group.id === linkMatch[1]);
            if (linkedGroup) {
              currentSection.groupId = linkedGroup.id;
              currentSection.groupLabel = linkedGroup.label;
            }
          }
        }
        continue;
      }
    }

    if (mode === "highlights") {
      const bullet = BULLET_LINE.exec(line);
      if (bullet) {
        highlights.push(buildEntry(bullet[1]!, bullet[2]!, bullet[3] ?? "", null));
        continue;
      }
    }

    if (currentSection) {
      const numbered = NUMBERED_LINE.exec(line);
      if (numbered) {
        currentSection.entries.push(
          buildEntry(numbered[1]!, numbered[2]!, numbered[3] ?? "", currentSection.groupId),
        );
        continue;
      }
      const bullet = BULLET_LINE.exec(line);
      if (bullet) {
        currentSection.entries.push(
          buildEntry(bullet[1]!, bullet[2]!, bullet[3] ?? "", currentSection.groupId),
        );
        continue;
      }
    }
  }

  const counts = statsLine ? STATS_COUNTS.exec(statsLine) : null;
  const timeMatch = statsLine ? STATS_TIME.exec(statsLine) : null;
  const overview = overviewLines.join(" ").replace(/\s+/g, " ").trim();

  const hasStructuredBody =
    highlights.length > 0 || sections.some((section) => section.entries.length > 0);

  return {
    date,
    title,
    statsLine,
    itemCount: counts ? Number(counts[1]) : null,
    sourceCount: counts ? Number(counts[2]) : null,
    generatedText: timeMatch ? timeMatch[1]!.trim() : null,
    overview: overview ? unescapeMarkdown(overview) : null,
    highlights,
    sections,
    unknown: !hasStructuredBody,
  };
}
