// 文本工具：Markdown 转义、安全 URL、截断、HTML 实体解码（纯函数）

const MARKDOWN_ESCAPE_PATTERN = /[\\[\]()<>*_`#|!&]/g;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** 转义所有外部文本里的 Markdown/HTML 特殊字符，防注入与链接破坏 */
export function escapeMarkdown(text: string): string {
  return text.replace(MARKDOWN_ESCAPE_PATTERN, (character) => `\\${character}`);
}

/** 只允许 http(s) URL；返回编码后的 href，非法返回 null */
export function toSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return parsed.href.replace(/</g, "%3C").replace(/>/g, "%3E");
}

/** 含括号或空白时用 <url> 包裹（CommonMark），否则直接放 */
function formatMarkdownHref(safeUrl: string): string {
  return /[()\s<>]/.test(safeUrl) ? `<${safeUrl}>` : safeUrl;
}

/**
 * 渲染加粗标题链接：合法 http(s) URL → **[转义标题](安全url)**；
 * 非法 URL → 只写 **转义标题**（纯文本，不渲染链接）。
 */
export function formatMarkdownTitleLink(title: string, rawUrl: string | null | undefined): string {
  const escapedTitle = escapeMarkdown(title);
  const safeUrl = toSafeHttpUrl(rawUrl);
  if (!safeUrl) return `**${escapedTitle}**`;
  return `**[${escapedTitle}](${formatMarkdownHref(safeUrl)})**`;
}

/** 按 Unicode 字符边界截断，超出时追加 … */
export function truncateChars(text: string, maxCharacters: number): string {
  const characters = Array.from(text);
  if (characters.length <= maxCharacters) return text;
  return `${characters.slice(0, maxCharacters).join("")}…`;
}

/**
 * 日报展示用摘要截断：超过 maxCharacters 时优先在标点/空白处断句（不早于上限的 60%），
 * 去掉结尾标点后追加 …；保证结果不超过 maxCharacters 个字符 + …。
 */
export function truncateAtBoundary(text: string, maxCharacters: number): string {
  const characters = Array.from(text);
  if (characters.length <= maxCharacters) return text;
  const window = characters.slice(0, maxCharacters);
  const minBreakIndex = Math.floor(maxCharacters * 0.6);
  let breakIndex = -1;
  for (let index = window.length - 1; index >= minBreakIndex; index--) {
    if (/[，。；、！？,.;!?\s]/.test(window[index])) {
      breakIndex = index;
      break;
    }
  }
  const keptCharacters = breakIndex >= 0 ? window.slice(0, breakIndex) : window;
  const trimmed = keptCharacters
    .join("")
    .replace(/[\s，。；、,.;]+$/, "")
    .trimEnd();
  return `${trimmed}…`;
}

/**
 * 今日概要裁剪：按完整句子边界收束，绝不输出半句 + …，
 * 先压缩换行/多空格并清理噪声标记；返回结果不超过 maxCharacters 个字（除非整段没有标点可断）。
 * 规则：
 * 1. 清洗后不超过上限 → 原样返回；
 * 2. 上限内存在句末标点（。！？；!?;）→ 截到最后一个句末标点（含紧跟的引号/括号），保持整句；
 * 3. 无句末标点 → 截到上限内最后一个逗号/顿号并补「。」；
 * 4. 连逗号/顿号都没有 → 保留整段清洗后的文本（不硬切半句）。
 */
export function clampOverviewAtSentenceBoundary(raw: string, maxCharacters = 240): string {
  const cleaned = cleanSummaryText(raw);
  const characters = Array.from(cleaned);
  if (characters.length <= maxCharacters) return cleaned;
  const window = characters.slice(0, maxCharacters);
  const closingMarks = new Set([..."”’」』）)\"'"]);
  const minBreakCharacters = Math.min(20, Math.floor(maxCharacters / 3));

  const sliceAt = (index: number): string => {
    let endIndex = index + 1;
    while (endIndex < window.length && closingMarks.has(window[endIndex])) endIndex += 1;
    return window.slice(0, endIndex).join("").trim();
  };

  for (let index = window.length - 1; index >= 0; index--) {
    if (/[。！？；!?;]/.test(window[index])) {
      if (index + 1 >= minBreakCharacters) return sliceAt(index);
      break;
    }
  }

  for (let index = window.length - 1; index >= 0; index--) {
    if (/[，、,]/.test(window[index])) {
      if (index + 1 >= minBreakCharacters) {
        const trimmed = window.slice(0, index).join("").trim().replace(/[\s，、,]+$/, "");
        if (trimmed) return `${trimmed}。`;
        break;
      }
      break;
    }
  }

  return cleaned;
}

/** 去掉 [图片]/[视频]/[链接] 噪声标记并压缩空白 */
export function cleanSummaryText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/\[(?:图片|视频|链接)\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const codePoint = Number.parseInt(lower.slice(2), 16);
      return isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : whole;
    }
    if (lower.startsWith("#")) {
      const codePoint = Number.parseInt(lower.slice(1), 10);
      return isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : whole;
    }
    return NAMED_HTML_ENTITIES[lower] ?? whole;
  });
}

function isValidCodePoint(codePoint: number): boolean {
  return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff;
}
