// URL 规范化与条目 id 生成（纯函数，便于单测）
import { createHash } from "node:crypto";
import { normalizeUrlWithOptions, SCRIPT_TRACKING_PARAM_NAMES } from "../../src/lib/url-core.ts";

/**
 * 抓取去重键选项：复用 src/lib/url-core.ts 的共享内核（host 小写 / 跟踪参数 / 末尾斜杠 / arXiv abs），
 * 但与 src 侧不同——保留 www、保留 hash、不排序 query、不归一 YouTube、跟踪参数不含 spm。
 * 这些差异是抓取去重键的既定口径，改动会让下一轮抓取产生新 id / 新合并，故刻意保持不变；
 * 与 focus-url / src/lib/url 的关系由 tests/url-parity.test.ts 固定。
 */
const DEDUPE_KEY_OPTIONS = {
  stripWww: false,
  stripHash: false,
  sortQuery: false,
  normalizeYouTube: false,
  omitProtocol: false,
  trackingParamNames: SCRIPT_TRACKING_PARAM_NAMES,
  lowercaseFallback: false,
} as const;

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
 * - 保留 www、hash 与 query 原始顺序（与 src 侧口径不同，见文件头注释）
 * 非法 / 非 http(s) URL 原样返回（调用方负责用 isHttpUrl 过滤）。
 */
export function normalizeUrl(rawUrl: string): string {
  return normalizeUrlWithOptions(rawUrl, DEDUPE_KEY_OPTIONS);
}

export function hashUrl(url: string): string {
  return createHash("sha1").update(normalizeUrl(url)).digest("hex").slice(0, 8);
}

/** {sourceId}-{sha1(规范化 url) 前 8 位} */
export function makeItemId(sourceId: string, url: string): string {
  return `${sourceId}-${hashUrl(url)}`;
}
