/// <reference types="astro/client" />
/**
 * 构建期从 docs/daily/*.md 提取最新一期日报的「今日概要」「今日要点」摘要，供总览页卡片使用。
 * 只解析契约约定的日报结构：# 标题、> 统计行、## 今日概要、## 🔥 今日要点 下的 - **[标题](url)** 条目。
 * 数据 lane 会对标题/摘要/URL 做 Markdown 反斜杠转义，这里解析后还原成纯文本再展示。
 */
import { dailyDates, loadDailyMarkdown } from "./daily-docs";

export interface DailyHighlight {
  title: string;
  url: string;
  summary: string | null;
  source: string | null;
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

/** 还原 Markdown 反斜杠转义：`\[` `\]` `\*` `\\` 等 → 字面字符 */
export function unescapeMarkdown(text: string): string {
  return text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, "$1");
}

/** 取某个二级标题下的正文（到下一个二级标题为止） */
function extractSection(markdown: string, headingPattern: RegExp): string | null {
  const match = headingPattern.exec(markdown);
  if (!match) return null;
  const afterHeading = markdown.slice(match.index + match[0].length);
  const nextHeadingIndex = afterHeading.search(/^##\s+/m);
  const body = (nextHeadingIndex >= 0 ? afterHeading.slice(0, nextHeadingIndex) : afterHeading).trim();
  return body || null;
}

/** 要点行：- **[标题](url)** — 摘要（来源：label）；标题/URL 里的反斜杠转义也要兼容 */
const HIGHLIGHT_LINE = /^\s*[-*]\s+\*\*\[((?:\\.|[^\\\]])+)\]\(((?:\\.|[^\\\s)])+)\)\*\*\s*(.*)$/;
const SOURCE_SUFFIX = /(?:（来源：([^）]+)）|\(来源：([^)]+)\))\s*$/;

export function parseDailyMarkdown(date: string, markdown: string): DailyDigest {
  const statsLine = markdown.match(/^>\s*(共[^\n]+)$/m)?.[1]?.trim() ?? null;

  const overviewSection = extractSection(markdown, /^##\s+今日概要\s*$/m);
  const overview = overviewSection
    ? overviewSection
        .split(/\n{2,}/)
        .map((paragraph) => unescapeMarkdown(paragraph.replace(/\s*\n\s*/g, " ").trim()))
        .filter(Boolean)
        .join(" ")
    : null;

  const highlights: DailyHighlight[] = [];
  const section = extractSection(markdown, /^##\s+.*今日要点.*$/m);
  if (section) {
    for (const line of section.split("\n")) {
      const bullet = HIGHLIGHT_LINE.exec(line);
      if (!bullet) continue;
      const [, rawTitle, rawUrl, rest = ""] = bullet;
      let summary = unescapeMarkdown(rest.trim().replace(/^—\s*/, "").trim());
      let source: string | null = null;
      const sourceMatch = SOURCE_SUFFIX.exec(summary);
      if (sourceMatch) {
        source = unescapeMarkdown((sourceMatch[1] ?? sourceMatch[2] ?? "").trim());
        summary = summary.slice(0, sourceMatch.index).trim();
      }
      highlights.push({
        title: unescapeMarkdown(rawTitle.trim()),
        url: unescapeMarkdown(rawUrl),
        summary: summary || null,
        source: source || null,
      });
      if (highlights.length >= 3) break;
    }
  }

  return { date, statsLine, overview: overview || null, highlights };
}

/** 最新一期日报摘要；docs/daily 为空时返回 null（卡片不渲染） */
export async function latestDailyDigest(): Promise<DailyDigest | null> {
  const latestDate = dailyDates[0];
  if (!latestDate) return null;
  const markdown = await loadDailyMarkdown(latestDate);
  if (!markdown) return null;
  return parseDailyMarkdown(latestDate, markdown);
}
