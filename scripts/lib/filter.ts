// 源内条目过滤：maxAgeDays / includeKeywords / excludeKeywords / skipUndated（纯函数）
import type { FeedItem, FilterConfig } from "./types.ts";

const MILLISECONDS_PER_DAY = 86_400_000;

export interface CompiledFilter {
  maxAgeMs: number | null;
  includeMatchers: RegExp[];
  excludeMatchers: RegExp[];
  skipUndated: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * ASCII 关键词用 "非字母数字" 边界，避免 AI 命中 mail/wait；
 * 中文等非 ASCII 关键词直接子串匹配（大小写不敏感）。
 */
export function keywordToRegExp(keyword: string): RegExp {
  const trimmed = keyword.trim();
  const escaped = escapeRegExp(trimmed);
  const startsWithAsciiWordCharacter = /^[A-Za-z0-9]/.test(trimmed);
  const endsWithAsciiWordCharacter = /[A-Za-z0-9]$/.test(trimmed);
  const prefix = startsWithAsciiWordCharacter ? "(?<![A-Za-z0-9])" : "";
  const suffix = endsWithAsciiWordCharacter ? "(?![A-Za-z0-9])" : "";
  return new RegExp(`${prefix}${escaped}${suffix}`, "i");
}

export function compileFilter(config: FilterConfig | undefined | null): CompiledFilter | null {
  if (!config) return null;
  const maxAgeMs =
    typeof config.maxAgeDays === "number" && Number.isFinite(config.maxAgeDays) && config.maxAgeDays > 0
      ? config.maxAgeDays * MILLISECONDS_PER_DAY
      : null;
  const includeMatchers = (config.includeKeywords ?? [])
    .filter((keyword) => typeof keyword === "string" && keyword.trim().length > 0)
    .map(keywordToRegExp);
  const excludeMatchers = (config.excludeKeywords ?? [])
    .filter((keyword) => typeof keyword === "string" && keyword.trim().length > 0)
    .map(keywordToRegExp);
  const skipUndated = config.skipUndated === true;
  if (maxAgeMs === null && includeMatchers.length === 0 && excludeMatchers.length === 0 && !skipUndated) {
    return null;
  }
  return { maxAgeMs, includeMatchers, excludeMatchers, skipUndated };
}

export function itemMatchesFilter(item: FeedItem, filter: CompiledFilter, nowMs: number): boolean {
  const publishedAt = item.publishedAt?.trim();
  if (!publishedAt) {
    if (filter.skipUndated) return false;
  } else if (filter.maxAgeMs !== null) {
    const publishedMs = Date.parse(publishedAt);
    if (!Number.isNaN(publishedMs) && nowMs - publishedMs > filter.maxAgeMs) return false;
  }

  if (filter.includeMatchers.length > 0 || filter.excludeMatchers.length > 0) {
    const haystack = `${item.title} ${item.summary ?? ""}`;
    if (filter.includeMatchers.length > 0 && !filter.includeMatchers.some((matcher) => matcher.test(haystack))) {
      return false;
    }
    if (filter.excludeMatchers.length > 0 && filter.excludeMatchers.some((matcher) => matcher.test(haystack))) {
      return false;
    }
  }
  return true;
}

export function applyItemFilter(
  items: FeedItem[],
  config: FilterConfig | undefined | null,
  nowMs: number = Date.now(),
): FeedItem[] {
  const compiled = compileFilter(config);
  if (!compiled) return items;
  return items.filter((item) => itemMatchesFilter(item, compiled, nowMs));
}
