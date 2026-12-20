/**
 * sitemap.xml 构建（纯函数，无 Astro 依赖）。
 * 输入由端点整理好的绝对地址列表，这里只做转义与排版。
 */
import { escapeXml } from "./xml";

export interface SitemapUrl {
  /** 页面绝对地址 */
  loc: string;
  /** YYYY-MM-DD（W3C 日期）；省略时不输出 lastmod */
  lastmod?: string | null;
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';
const SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";

/** 生成标准 sitemap urlset 文档 */
export function buildSitemapXml(urls: SitemapUrl[]): string {
  const lines: string[] = [XML_DECLARATION, `<urlset xmlns="${SITEMAP_NAMESPACE}">`];
  for (const entry of urls) {
    lines.push("  <url>", `    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    lines.push("  </url>");
  }
  lines.push("</urlset>", "");
  return lines.join("\n");
}
