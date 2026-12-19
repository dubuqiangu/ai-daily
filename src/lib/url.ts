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
