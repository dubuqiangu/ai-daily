/**
 * 共享 URL 规范化内核（纯函数，无 Node/DOM 依赖）。
 *
 * 三个调用方共用同一套 host 小写 / 跟踪参数 / 末尾斜杠 / arXiv 规则，只在选项上不同：
 *   - scripts/lib/url.ts   抓取去重键：保留 www / hash / query 顺序，跟踪参数不含 spm
 *                          （保持既有抓取去重结果不变，避免下一轮抓取产生新 id / 新合并）；
 *   - src/lib/focus-url.ts 聚焦榜 URL 单元键：去 www / hash、query 排序、YouTube 归一、去 spm；
 *   - src/lib/url.ts       日报回填匹配键：在 focus 口径基础上去协议，只返回 host+path+query。
 */

/** 非法 / 非 http(s) URL 或非 http(s) 协议时原样返回（trim 后） */
export interface NormalizeUrlOptions {
  /** 去掉 www. 前缀 */
  stripWww: boolean;
  /** 去掉 #hash */
  stripHash: boolean;
  /** query 参数按 key 排序（保留同名参数相对顺序） */
  sortQuery: boolean;
  /** 把 YouTube 各种链接归一为 https://youtube.com/watch?v=<id> */
  normalizeYouTube: boolean;
  /** 只返回 host+path+query（不带协议） */
  omitProtocol: boolean;
  /** 额外丢弃的跟踪参数名（小写）；utm_* 前缀总是丢弃 */
  trackingParamNames: ReadonlySet<string>;
  /** 非法 / 非 http(s) 输入是否做「小写 + 去末尾斜杠」兜底；false 时原样返回 trim 结果 */
  lowercaseFallback: boolean;
}

/** src 侧（focus-url / url）共用的跟踪参数：并集，含 spm 与 mc_cid / mc_eid */
export const SHARED_TRACKING_PARAM_NAMES: ReadonlySet<string> = new Set([
  "ref",
  "ref_src",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "spm",
]);

/** scripts 侧（抓取去重）沿用原有集合：不含 spm，避免改变既有去重结果 */
export const SCRIPT_TRACKING_PARAM_NAMES: ReadonlySet<string> = new Set([
  "ref",
  "ref_src",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
]);

const YOUTUBE_ID_PATTERN = /^[\w-]{6,}$/;
const ARXIV_ABS_PATTERN = /^\/abs\/(\d{4}\.\d{4,5})(?:v\d+)?$/i;

function extractYouTubeVideoId(parsed: URL, hostWithoutWww: string): string | null {
  if (hostWithoutWww === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return id && YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }
  if (hostWithoutWww !== "youtube.com" && !hostWithoutWww.endsWith(".youtube.com")) return null;
  if (parsed.pathname === "/watch") {
    const videoId = parsed.searchParams.get("v");
    return videoId && YOUTUBE_ID_PATTERN.test(videoId) ? videoId : null;
  }
  const pathMatch = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)/);
  return pathMatch && YOUTUBE_ID_PATTERN.test(pathMatch[1]) ? pathMatch[1] : null;
}

function fallbackUrl(trimmed: string, options: NormalizeUrlOptions): string {
  if (!options.lowercaseFallback) return trimmed;
  return trimmed.replace(/\/+$/, "").toLowerCase();
}

export function normalizeUrlWithOptions(rawUrl: string, options: NormalizeUrlOptions): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return fallbackUrl(trimmed, options);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return fallbackUrl(trimmed, options);
  }

  parsed.hostname = parsed.hostname.toLowerCase();

  for (const key of [...parsed.searchParams.keys()]) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith("utm_") || options.trackingParamNames.has(lowerKey)) {
      parsed.searchParams.delete(key);
    }
  }
  if (options.sortQuery) parsed.searchParams.sort();

  if (parsed.pathname.length > 1) {
    const strippedPath = parsed.pathname.replace(/\/+$/, "");
    parsed.pathname = strippedPath || "/";
  }
  if (options.stripHash) parsed.hash = "";

  const hostWithoutWww = parsed.hostname.replace(/^www\./, "");
  if (hostWithoutWww === "arxiv.org") {
    parsed.protocol = "https:";
    parsed.hostname = "arxiv.org";
    const absMatch = parsed.pathname.match(ARXIV_ABS_PATTERN);
    if (absMatch) parsed.pathname = `/abs/${absMatch[1]}`;
  } else if (options.normalizeYouTube) {
    const youtubeId = extractYouTubeVideoId(parsed, hostWithoutWww);
    if (youtubeId) return `https://youtube.com/watch?v=${youtubeId}`;
  }

  if (options.stripWww) parsed.hostname = hostWithoutWww;

  if (options.omitProtocol) {
    const query = parsed.searchParams.toString();
    return `${parsed.hostname}${parsed.pathname}${query ? `?${query}` : ""}${parsed.hash}`;
  }
  return parsed.toString();
}
