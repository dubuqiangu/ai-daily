/**
 * XML 基础工具：转义与日期格式化。纯函数、无 Astro / DOM 依赖，供 seo / rss / sitemap 复用。
 */

/** XML 文本与属性转义（覆盖五个预定义实体） */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const UTC_PLUS_8_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * 把 ISO 时间或 YYYY-MM-DD 统一成东八区的 YYYY-MM-DD（sitemap lastmod / JSON-LD datePublished 用）。
 * 空值或非法日期返回 null，由调用方决定是否省略该字段。
 */
export function xmlDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  return new Date(time + UTC_PLUS_8_OFFSET_MS).toISOString().slice(0, 10);
}
