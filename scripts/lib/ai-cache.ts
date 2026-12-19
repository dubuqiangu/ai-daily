// AI 摘要缓存（data/ai-cache.json）：{ [itemId]: summary, overview: { date, text } }
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export interface AiOverviewCache {
  date: string;
  text: string;
}

export interface AiCache {
  overview?: AiOverviewCache;
  [key: string]: string | AiOverviewCache | undefined;
}

export function readAiCache(cachePath: string): AiCache {
  if (!existsSync(cachePath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(cachePath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as AiCache;
  } catch {
    return {};
  }
}

export function writeAiCache(cachePath: string, cache: AiCache): void {
  writeFileSync(cachePath, JSON.stringify(cache), "utf8");
}

export function readCachedSummary(cache: AiCache, itemId: string): string | null {
  const value = cache[itemId];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
