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

/** 跟踪参数：归一化 URL 时丢弃（与数据 lane 的去重规则一致） */
const TRACKING_PARAM = /^(utm_.*|ref|ref_src|fbclid|gclid|spm)$/i;

/**
 * 归一化 URL，用于跨源去重与日报条目回填匹配：
 * 统一小写 host、去 www 前缀、去末尾斜杠、丢弃跟踪参数与 hash、arXiv 链接去版本号（vN）。
 */
export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let path = parsed.pathname.replace(/\/+$/, "");
    if (host === "arxiv.org") path = path.replace(/v\d+$/i, "");
    const keptParams = [...parsed.searchParams.entries()]
      .filter(([key]) => !TRACKING_PARAM.test(key))
      .sort(([keyA], [keyB]) => keyA.localeCompare(keyB));
    const query = keptParams.length > 0 ? `?${new URLSearchParams(keptParams).toString()}` : "";
    return `${host}${path}${query}`;
  } catch {
    return trimmed.replace(/\/+$/, "").toLowerCase();
  }
}

/** 是否是可安全渲染为外链的 http(s) 地址 */
export function isSafeExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}
