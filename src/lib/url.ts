import { normalizeUrlWithOptions, SHARED_TRACKING_PARAM_NAMES } from "./url-core";

/**
 * 内部链接加上部署 base 前缀。
 * BASE_URL 由 Astro 按 astro.config 的 base 注入：默认是 "/"，部署到子路径
 * （如 BASE_PATH=/ai-daily）时是 "/ai-daily/"。外链、锚点、相对路径原样返回。
 */
export function withBase(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const base = import.meta.env.BASE_URL || "/";
  const trimmedBase = base.replace(/\/+$/, "");
  const normalizedPath = path.replace(/^\/+/, "");
  return normalizedPath ? `${trimmedBase}/${normalizedPath}` : `${trimmedBase}/`;
}

/**
 * 日报回填匹配键（与 focus-url.ts 共用 url-core.ts）：
 * 统一小写 host、去 www 前缀、去末尾斜杠、去 hash、query 排序、丢弃跟踪参数（utm_* / ref / ref_src /
 * fbclid / gclid / mc_cid / mc_eid / spm）、arXiv abs 去版本号；只返回 host+path+query（不带协议）。
 * 非 http(s) 或非法输入回退为「trim + 去末尾斜杠 + 小写」。
 */
const MATCH_KEY_OPTIONS = {
  stripWww: true,
  stripHash: true,
  sortQuery: true,
  normalizeYouTube: false,
  omitProtocol: true,
  trackingParamNames: SHARED_TRACKING_PARAM_NAMES,
  lowercaseFallback: true,
} as const;

export function normalizeUrl(raw: string): string {
  return normalizeUrlWithOptions(raw, MATCH_KEY_OPTIONS);
}

/** 是否是可安全渲染为外链的 http(s) 地址 */
export function isSafeExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}
