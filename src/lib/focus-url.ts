/** 聚焦榜 URL 规范化（纯函数）。 */
const TRACKING_PARAM_NAMES = new Set(["ref", "ref_src", "fbclid", "gclid", "mc_cid", "mc_eid"]);
const YOUTUBE_ID_PATTERN = /^[\w-]{6,}$/;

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

/**
 * 规范化 URL 作为 URL 单元键：是 scripts/lib/url.ts normalizeUrl 的超集：
 * 在 normalizeUrl 口径（host 小写、去 www、去跟踪参数、去末尾斜杠、arXiv abs 去版本号并升级 https）之上，
 * 另做 searchParams 排序、去 hash、YouTube 归一（各种链接归一为 video id）；非法 / 非 http(s) URL 原样返回。
 */
export function normalizeFocusUrl(rawUrl: string): string {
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
  parsed.searchParams.sort();

  if (parsed.pathname.length > 1) {
    const strippedPath = parsed.pathname.replace(/\/+$/, "");
    parsed.pathname = strippedPath || "/";
  }
  parsed.hash = "";

  const hostWithoutWww = parsed.hostname.replace(/^www\./, "");
  if (hostWithoutWww === "arxiv.org") {
    parsed.protocol = "https:";
    parsed.hostname = "arxiv.org";
    const absMatch = parsed.pathname.match(/^\/abs\/(\d{4}\.\d{4,5})(?:v\d+)?$/i);
    if (absMatch) parsed.pathname = `/abs/${absMatch[1]}`;
    return parsed.toString();
  }

  const youtubeId = extractYouTubeVideoId(parsed, hostWithoutWww);
  if (youtubeId) return `https://youtube.com/watch?v=${youtubeId}`;

  parsed.hostname = hostWithoutWww;
  return parsed.toString();
}
