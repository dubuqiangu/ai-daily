// URL 规范化与条目 id 生成（纯函数，便于单测）
import { createHash } from "node:crypto";

const TRACKING_PARAM_NAMES = new Set(["ref", "ref_src", "fbclid", "gclid", "mc_cid", "mc_eid"]);

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 规范化 URL 作为去重键：
 * - 去掉跟踪参数（utm_* / ref / ref_src / fbclid / gclid / mc_cid / mc_eid）
 * - host 小写
 * - 去掉末尾斜杠（根路径除外）
 * - arXiv abs URL 去掉版本号 vN 并统一为 https（仅对 arXiv，其余 http 不动，避免改变语义）
 * 非法 URL 原样返回（调用方负责用 isHttpUrl 过滤）。
 */
export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return trimmed;

  parsed.hostname = parsed.hostname.toLowerCase();

  for (const key of [...parsed.searchParams.keys()]) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith("utm_") || TRACKING_PARAM_NAMES.has(lowerKey)) {
      parsed.searchParams.delete(key);
    }
  }

  if (parsed.pathname.length > 1) {
    const strippedPath = parsed.pathname.replace(/\/+$/, "");
    parsed.pathname = strippedPath || "/";
  }

  const hostWithoutWww = parsed.hostname.replace(/^www\./, "");
  if (hostWithoutWww === "arxiv.org") {
    parsed.protocol = "https:";
    parsed.hostname = "arxiv.org";
    const absMatch = parsed.pathname.match(/^\/abs\/(\d{4}\.\d{4,5})(?:v\d+)?$/i);
    if (absMatch) parsed.pathname = `/abs/${absMatch[1]}`;
  }

  return parsed.toString();
}

export function hashUrl(url: string): string {
  return createHash("sha1").update(normalizeUrl(url)).digest("hex").slice(0, 8);
}

/** {sourceId}-{sha1(规范化 url) 前 8 位} */
export function makeItemId(sourceId: string, url: string): string {
  return `${sourceId}-${hashUrl(url)}`;
}
