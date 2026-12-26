/**
 * SEO 纯函数：canonical / Open Graph / Twitter / JSON-LD 构建，以及 XML 工具重导出。
 * 不依赖 Astro 运行时；Layout 只在构建期调用。无站点配置（Astro.site 为空）时，
 * 依赖绝对 URL 的字段一律跳过，绝不输出 localhost 或占位域名。
 */
import { escapeXml, xmlDate } from "./xml";

export { escapeXml, xmlDate };
export { buildRssXml, rssPubDate, type RssChannel, type RssItem } from "./rss";
export { buildSitemapXml, type SitemapUrl } from "./sitemap";

const SITE_NAME = "AI 日报";
const DEFAULT_LOCALE = "zh_CN";
const DEFAULT_IMAGE_WIDTH = 1200;
const DEFAULT_IMAGE_HEIGHT = 630;

/** 截断到最多 maxLength 个字符（按码点计数，避免切坏 emoji / 代理对），超出时补省略号 */
export function clampText(text: string, maxLength: number): string {
  const chars = [...text];
  if (chars.length <= maxLength) return text;
  return `${chars.slice(0, Math.max(0, maxLength - 1)).join("").trimEnd()}…`;
}

/** 取 origin（协议 + 主机，无路径、无末尾斜杠）；非 http(s) 或非法地址返回 null */
export function normalizeOrigin(origin: string | URL | null | undefined): string | null {
  if (!origin) return null;
  try {
    const parsed = origin instanceof URL ? origin : new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/** 规范化 base 路径：始终以 "/" 开头和结尾；空值或 "/" 归为 "/" */
export function normalizeBasePath(basePath: string | null | undefined): string {
  const trimmed = (basePath ?? "").trim();
  if (!trimmed || trimmed === "/") return "/";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const withTrailing = withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
  return withTrailing.replace(/\/{2,}/g, "/");
}

/** 去掉 pathname 里已有的 base 前缀，得到相对站点 base 的页面路径（幂等：带或不带 base 都返回同一结果） */
export function stripBasePath(pathname: string, basePath: string): string {
  const base = normalizeBasePath(basePath);
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname || ""}`;
  if (base === "/") return normalizedPath;
  const baseWithoutTrailing = base.slice(0, -1);
  if (normalizedPath === baseWithoutTrailing) return "/";
  if (normalizedPath.startsWith(base)) return `/${normalizedPath.slice(base.length)}`;
  return normalizedPath;
}

/**
 * 绝对 canonical 地址：用 URL 解析器相对 base 根拼接（等价于 new URL(withBase(path), Astro.site)），
 * 不手写字符串拼接，路径里的特殊字符也能被正确编码。
 * origin 缺失或非法时返回 null（调用方跳过 canonical / og:url / JSON-LD）。
 */
export function buildCanonical(
  origin: string | URL | null | undefined,
  basePath: string,
  pathname: string,
): string | null {
  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) return null;
  const base = normalizeBasePath(basePath);
  const relativePath = stripBasePath(pathname || "/", base).replace(/^\/+/, "");
  try {
    const baseUrl = new URL(base, `${normalizedOrigin}/`);
    return new URL(relativePath, baseUrl).toString();
  } catch {
    return null;
  }
}

export interface MetaTag {
  /** 输出成 <meta property="..."> 还是 <meta name="..."> */
  kind: "property" | "name";
  name: string;
  content: string;
}

export interface OpenGraphInput {
  title: string;
  description: string;
  /** 页面绝对 URL；无站点配置时传 null，省略 og:url */
  url?: string | null;
  /** 分享图绝对 URL；传 null 时省略 og:image / twitter:image */
  imageUrl?: string | null;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  type?: "website" | "article";
  siteName?: string;
  locale?: string;
}

/** Open Graph + Twitter Card 元标签列表（按输出顺序） */
export function buildOpenGraph(input: OpenGraphInput): MetaTag[] {
  const siteName = input.siteName ?? SITE_NAME;
  const locale = input.locale ?? DEFAULT_LOCALE;
  const tags: MetaTag[] = [
    { kind: "property", name: "og:type", content: input.type ?? "website" },
    { kind: "property", name: "og:site_name", content: siteName },
    { kind: "property", name: "og:title", content: input.title },
    { kind: "property", name: "og:description", content: input.description },
  ];
  if (input.url) tags.push({ kind: "property", name: "og:url", content: input.url });
  tags.push({ kind: "property", name: "og:locale", content: locale });

  if (input.imageUrl) {
    tags.push(
      { kind: "property", name: "og:image", content: input.imageUrl },
      { kind: "property", name: "og:image:width", content: String(input.imageWidth ?? DEFAULT_IMAGE_WIDTH) },
      { kind: "property", name: "og:image:height", content: String(input.imageHeight ?? DEFAULT_IMAGE_HEIGHT) },
      { kind: "property", name: "og:image:alt", content: input.imageAlt ?? input.title },
    );
  }

  tags.push(
    {
      kind: "name",
      name: "twitter:card",
      content: input.imageUrl ? "summary_large_image" : "summary",
    },
    { kind: "name", name: "twitter:title", content: input.title },
    { kind: "name", name: "twitter:description", content: input.description },
  );
  if (input.imageUrl) tags.push({ kind: "name", name: "twitter:image", content: input.imageUrl });
  return tags;
}

export interface WebsiteJsonLdInput {
  name: string;
  /** 站点根绝对 URL（以 / 结尾） */
  url: string;
  description: string;
  inLanguage?: string;
  publisherName?: string;
  /** 搜索页绝对 URL；提供时输出 SearchAction（target 拼 ?q={search_term_string}） */
  searchUrl?: string | null;
}

/** 全站 WebSite 结构化数据（所有页面共用的主实体） */
export function buildWebsiteJsonLd(input: WebsiteJsonLdInput): Record<string, unknown> {
  const publisherName = input.publisherName ?? input.name;
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name,
    url: input.url,
    description: input.description,
    inLanguage: input.inLanguage ?? "zh-CN",
    publisher: {
      "@type": "Organization",
      name: publisherName,
      url: input.url,
    },
  };
  if (input.searchUrl) {
    jsonLd.potentialAction = {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${input.searchUrl}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    };
  }
  return jsonLd;
}

export interface ArticleJsonLdInput {
  /** 形如「AI 日报 · 2026-12-20」 */
  headline: string;
  /** YYYY-MM-DD */
  datePublished: string;
  description: string;
  /** 当期日报绝对 URL */
  url: string;
  inLanguage?: string;
  publisherName?: string;
  /** 站点根绝对 URL */
  websiteUrl: string;
  websiteName?: string;
}

/** 日报页 Article 结构化数据（isPartOf 指回 WebSite） */
export function buildArticleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
  const publisherName = input.publisherName ?? SITE_NAME;
  const websiteName = input.websiteName ?? publisherName;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    description: input.description,
    datePublished: input.datePublished,
    url: input.url,
    inLanguage: input.inLanguage ?? "zh-CN",
    publisher: {
      "@type": "Organization",
      name: publisherName,
      url: input.websiteUrl,
    },
    isPartOf: {
      "@type": "WebSite",
      name: websiteName,
      url: input.websiteUrl,
    },
  };
}

export interface CollectionPageItemInput {
  name: string;
  url: string;
}

export interface CollectionPageJsonLdInput {
  name: string;
  description: string;
  /** 聚合页自身的绝对 URL */
  url: string;
  items: CollectionPageItemInput[];
  /** 站点根绝对 URL（isPartOf 指回 WebSite） */
  websiteUrl: string;
  websiteName?: string;
  inLanguage?: string;
}

/** ItemList 最多收录的条目数 */
const COLLECTION_PAGE_MAX_ITEMS = 10;

/** 只放行 http(s) 绝对地址；非法条目跳过 */
function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 聚合页（首页 / 分组页）CollectionPage 结构化数据：
 * mainEntity 为 ItemList，按传入顺序取前 10 条合法 http(s) 条目；没有合法条目时省略 mainEntity。
 */
export function buildCollectionPageJsonLd(input: CollectionPageJsonLdInput): Record<string, unknown> {
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    description: input.description,
    url: input.url,
    inLanguage: input.inLanguage ?? "zh-CN",
    isPartOf: {
      "@type": "WebSite",
      name: input.websiteName ?? SITE_NAME,
      url: input.websiteUrl,
    },
  };

  const listItems: Record<string, unknown>[] = [];
  for (const item of input.items) {
    if (listItems.length >= COLLECTION_PAGE_MAX_ITEMS) break;
    if (!isHttpUrl(item.url)) continue;
    listItems.push({
      "@type": "ListItem",
      position: listItems.length + 1,
      name: item.name,
      url: item.url,
    });
  }
  if (listItems.length > 0) {
    jsonLd.mainEntity = {
      "@type": "ItemList",
      numberOfItems: listItems.length,
      itemListElement: listItems,
    };
  }
  return jsonLd;
}

const UNSAFE_JSON_CHARS: Record<string, string> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/** 序列化 JSON-LD 并转义 < > & 与行分隔符，防止内容提前闭合 <script>；结果仍可被 JSON.parse */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) => UNSAFE_JSON_CHARS[char] ?? char);
}
