/** 聚焦榜 URL 规范化（纯函数，复用 url-core.ts 共享内核）。 */
import { normalizeUrlWithOptions, SHARED_TRACKING_PARAM_NAMES } from "./url-core";

/**
 * 规范化 URL 作为 URL 单元键：
 * - 与 scripts/lib/url.ts 共享 url-core.ts 的 host 小写 / 跟踪参数 / 末尾斜杠 / arXiv 规则；
 * - 额外：去 www、去 hash、query 排序、YouTube 各种链接归一为 https://youtube.com/watch?v=<id>；
 * - 非 http(s) 或非法 URL 原样返回（trim 后）。
 * 与 scripts/lib/url.ts 的差异（保留 www / hash / query 顺序、不归一 YouTube）是抓取去重键的既定口径，
 * 由 tests/url-parity.test.ts 固定。
 */
const FOCUS_URL_OPTIONS = {
  stripWww: true,
  stripHash: true,
  sortQuery: true,
  normalizeYouTube: true,
  omitProtocol: false,
  trackingParamNames: SHARED_TRACKING_PARAM_NAMES,
  lowercaseFallback: false,
} as const;

export function normalizeFocusUrl(rawUrl: string): string {
  return normalizeUrlWithOptions(rawUrl, FOCUS_URL_OPTIONS);
}
