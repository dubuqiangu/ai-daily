// 各源抓取适配器：统一走 http.ts 的重试封装，输出 FeedItem（未规范化 URL，由 fetch-all 统一处理）
import Parser from "rss-parser";
import type { FeedItem, FieldMap, SourceConfig } from "./types.ts";
import { fetchJson, fetchTextWithRetry } from "./http.ts";
import { isHttpUrl, makeItemId } from "./url.ts";
import { decodeHtmlEntities } from "./text.ts";

export { makeItemId } from "./url.ts";

const rssParser = new Parser();
const LONG_TIMEOUT_MS = 25_000;

function sliceCharacters(text: string, maxLength: number): string {
  const characters = Array.from(text);
  return characters.length > maxLength ? characters.slice(0, maxLength).join("") : text;
}

function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function stripHtml(text: string | undefined | null, maxLength = 200): string | undefined {
  if (!text) return undefined;
  const plain = cleanWhitespace(decodeHtmlEntities(text).replace(/<[^>]+>/g, " "));
  return plain ? sliceCharacters(plain, maxLength) : undefined;
}

const NAIVE_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/;

function toDate(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // 无时区的本地时间（如 HelloGitHub 的 updated_at）按北京时间解释
  const normalizedInput = NAIVE_DATETIME_PATTERN.test(trimmed) ? `${trimmed.replace(" ", "T")}+08:00` : trimmed;
  const parsed = new Date(normalizedInput);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

// 聚合站条目链接 → 原文链接（arXiv 等）
function toArxivAbsUrl(url: string): string | null {
  // 支持 papers.cool/arxiv/{id} 与 papers.cool/arxiv/{cat}/{id}（id 可带版本号）
  const match = url.match(/\/arxiv(?:\/[^/]+)?\/(\d{4}\.\d{4,5})(v\d+)?$/i);
  if (match) return `https://arxiv.org/abs/${match[1]}${match[2] ?? ""}`;
  // huggingface.co/papers/{arxivId}
  const hfMatch = url.match(/huggingface\.co\/papers\/(\d{4}\.\d{4,5})/i);
  if (hfMatch) return `https://arxiv.org/abs/${hfMatch[1]}`;
  return null;
}

// ── rss / rsshub ─────────────────────────────────────────────
function resolveFeedUrl(source: SourceConfig): string {
  if (source.type !== "rsshub") return source.url;
  const baseUrl = process.env.RSSHUB_BASE_URL?.trim();
  if (!baseUrl) return source.url;
  let parsedBase: URL;
  try {
    parsedBase = new URL(baseUrl);
  } catch {
    throw new Error(`RSSHUB_BASE_URL 非法：${baseUrl}`);
  }
  if (parsedBase.protocol !== "http:" && parsedBase.protocol !== "https:") {
    throw new Error(`RSSHUB_BASE_URL 必须是 http(s) URL：${baseUrl}`);
  }
  const routeMatch = source.url.match(/^https?:\/\/[^/]+(\/.*)?$/);
  const routePath = routeMatch?.[1] ?? `/${source.id}`;
  return `${baseUrl.replace(/\/+$/, "")}${routePath}`;
}

function extractRssSummary(entry: Parser.Item): string | undefined {
  const customFields = entry as Record<string, unknown>;
  const contentEncodedRaw = customFields["content:encoded"];
  const contentEncoded = typeof contentEncodedRaw === "string" ? contentEncodedRaw : undefined;
  return entry.contentSnippet || contentEncoded || entry.content || entry.summary || undefined;
}

function resolveRelativeUrl(link: string, baseUrl: string): string | null {
  try {
    return new URL(link, baseUrl).toString();
  } catch {
    return null;
  }
}

export async function fetchRss(source: SourceConfig): Promise<FeedItem[]> {
  const feedUrl = resolveFeedUrl(source);
  // rss-parser 内置请求不带 gzip 头（部分源 406），统一自行抓取再解析
  const xml = await fetchTextWithRetry(feedUrl, { timeoutMs: LONG_TIMEOUT_MS });
  const feed = await rssParser.parseString(xml);
  const items: FeedItem[] = [];
  for (const entry of feed.items ?? []) {
    const rawLink = typeof entry.link === "string" ? entry.link.trim() : "";
    if (!rawLink) continue;
    const resolvedLink = resolveRelativeUrl(rawLink, source.url);
    if (!resolvedLink) continue;
    const finalLink = resolveRssItemUrl(source, entry, resolvedLink);
    if (!finalLink || !isHttpUrl(finalLink)) continue;
    const title = cleanWhitespace(typeof entry.title === "string" ? entry.title : "") || "(无标题)";
    items.push({
      id: makeItemId(source.id, finalLink),
      title,
      url: finalLink,
      sourceId: source.id,
      group: source.group,
      heat: null,
      heatLabel: null,
      publishedAt: toDate(entry.isoDate ?? entry.pubDate),
      summary: stripHtml(extractRssSummary(entry)) ?? null,
    });
  }
  return items;
}

// RSS 站内锚点 → 原文链接（techmeme 从描述提取外链，papers-cool 重写到 arXiv）
function resolveRssItemUrl(source: SourceConfig, entry: Parser.Item, link: string): string {
  if (source.id === "techmeme") {
    const customFields = entry as Record<string, unknown>;
    const contentEncodedRaw = customFields["content:encoded"];
    const contentEncoded = typeof contentEncodedRaw === "string" ? contentEncodedRaw : undefined;
    return extractExternalLink(entry.content ?? contentEncoded, "techmeme.com") ?? link;
  }
  if (source.id === "papers-cool") {
    return toArxivAbsUrl(link) ?? link;
  }
  return link;
}

// 从 techmeme RSS 的 content/description 中提取第一个外部链接
export function extractExternalLink(html: string | undefined, selfHost: string): string | null {
  if (!html) return null;
  const normalizedSelfHost = selfHost.toLowerCase();
  // techmeme 的 RSS 用大写 <A HREF="...">，必须开 i 标志
  for (const match of html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"/gi)) {
    try {
      const host = new URL(match[1]).hostname.toLowerCase();
      const isSelfHost = host === normalizedSelfHost || host.endsWith(`.${normalizedSelfHost}`);
      if (!isSelfHost) return match[1];
    } catch {
      // 非法链接，继续找下一个
    }
  }
  return null;
}

// ── json 适配器 ──────────────────────────────────────────────
type JsonAdapter = (source: SourceConfig, payload: unknown) => FeedItem[];

interface AlgoliaHit {
  objectID?: string;
  title?: string;
  url?: string | null;
  points?: number;
  created_at?: string;
}

const hackerNewsAdapter: JsonAdapter = (source, payload) => {
  const hits = ((payload as { hits?: AlgoliaHit[] }).hits ?? []) as AlgoliaHit[];
  return hits
    .filter((hit) => hit.title)
    .map((hit) => {
      const discussionUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;
      const url = hit.url || discussionUrl;
      const points = hit.points ?? null;
      return {
        id: makeItemId(source.id, url),
        title: hit.title!.trim(),
        url,
        sourceId: source.id,
        group: source.group,
        heat: points,
        heatLabel: points != null ? `${points}↑` : null,
        publishedAt: toDate(hit.created_at),
        summary: null,
      };
    });
};

interface HelloGithubItem {
  item_id?: string;
  full_name?: string;
  title?: string;
  summary?: string;
  clicks_total?: number;
  updated_at?: string;
}

const hellogithubAdapter: JsonAdapter = (source, payload) => {
  const items = ((payload as { data?: HelloGithubItem[] }).data ?? []) as HelloGithubItem[];
  return items
    .filter((item) => item.full_name && item.title)
    .map((item) => {
      // API 不给仓库链接，但 full_name 就是 GitHub 仓库路径，原链即 github.com/{full_name}
      const url = `https://github.com/${item.full_name}`;
      const clicks = item.clicks_total ?? null;
      return {
        id: makeItemId(source.id, url),
        title: item.title!.trim(),
        url,
        sourceId: source.id,
        group: source.group,
        heat: clicks,
        heatLabel: clicks != null ? `累计点击 ${clicks}` : null,
        publishedAt: toDate(item.updated_at),
        summary: stripHtml(item.summary, 300) ?? null,
      };
    });
};

interface HfPaperEntry {
  title?: string;
  paper?: {
    id?: string;
    title?: string;
    upvotes?: number;
    publishedAt?: string;
  };
  publishedAt?: string;
}

const hfPapersAdapter: JsonAdapter = (source, payload) => {
  const entries = (payload as HfPaperEntry[]) ?? [];
  return entries
    .filter((entry) => entry.paper?.id && (entry.paper.title ?? entry.title))
    .map((entry) => {
      // HF 页面只是中转，原文在 arXiv
      const url = `https://arxiv.org/abs/${entry.paper!.id}`;
      const upvotes = entry.paper!.upvotes ?? null;
      return {
        id: makeItemId(source.id, url),
        title: cleanWhitespace((entry.paper!.title ?? entry.title) as string),
        url,
        sourceId: source.id,
        group: source.group,
        heat: upvotes,
        heatLabel: upvotes != null ? `${upvotes}↑` : null,
        publishedAt: toDate(entry.paper!.publishedAt ?? entry.publishedAt),
        summary: null,
      };
    });
};

interface AlphaxivPaper {
  source_id?: string;
  title?: string;
  first_publication_date?: string;
  metrics?: { total_votes?: number; public_total_votes?: number };
}

const ARXIV_ID_PATTERN = /^\d{4}\.\d{4,5}(v\d+)?$/;

/** alphaXiv 的 source_id 可能是纯 arXiv id，也可能带 slug（如 2612.meshfree-optimization-...） */
export function resolveAlphaxivUrl(sourceId: string): string {
  const trimmed = sourceId.trim();
  if (ARXIV_ID_PATTERN.test(trimmed)) return `https://arxiv.org/abs/${trimmed}`;
  return `https://www.alphaxiv.org/abs/${encodeURIComponent(trimmed)}`;
}

const alphaxivAdapter: JsonAdapter = (source, payload) => {
  const papers = ((payload as { papers?: AlphaxivPaper[] }).papers ?? []) as AlphaxivPaper[];
  return papers
    .filter((paper) => paper.source_id && paper.title)
    .map((paper) => {
      // 纯 arXiv id 时原文在 arXiv；带 slug 的只能指向 alphaxiv 页面
      const url = resolveAlphaxivUrl(paper.source_id!);
      const votes = paper.metrics?.public_total_votes ?? paper.metrics?.total_votes ?? null;
      return {
        id: makeItemId(source.id, url),
        title: cleanWhitespace(paper.title!),
        url,
        sourceId: source.id,
        group: source.group,
        heat: votes,
        heatLabel: votes != null ? `${votes}↑` : null,
        publishedAt: toDate(paper.first_publication_date),
        summary: null,
      };
    });
};

interface AihotItem {
  title?: string;
  originalTitle?: string | null;
  summary?: string;
  links?: { aihot?: string; original?: string | null };
  publishedAt?: string;
  score?: number;
}

// AIHOT /api/v1/items：links.original 是第三方原文，links.aihot 是站内页
const aihotAdapter: JsonAdapter = (source, payload) => {
  const items = ((payload as { items?: AihotItem[] }).items ?? []) as AihotItem[];
  return items
    .filter((item) => item.title && (item.links?.original ?? item.links?.aihot))
    .map((item) => {
      const url = item.links!.original || item.links!.aihot!;
      const heat = item.score ?? null;
      return {
        id: makeItemId(source.id, url),
        title: item.title!.trim(),
        url,
        sourceId: source.id,
        group: source.group,
        heat,
        heatLabel: heat != null ? `${heat} 分` : null,
        publishedAt: toDate(item.publishedAt),
        summary: item.summary?.trim() || null,
      };
    });
};

// 已知端点结构的 json 源写小 adapter；未适配的源走通用兜底（支持 fieldMap 字段映射）
const jsonAdapters: Record<string, JsonAdapter> = {
  "hacker-news": hackerNewsAdapter,
  hellogithub: hellogithubAdapter,
  "hf-papers": hfPapersAdapter,
  alphaxiv: alphaxivAdapter,
  aihot: aihotAdapter,
};

const GENERIC_ARRAY_KEYS = ["items", "data", "results", "papers", "hits", "records", "articles"];

function findEntryArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null);
  }
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    for (const key of GENERIC_ARRAY_KEYS) {
      const candidate = record[key];
      if (Array.isArray(candidate)) {
        return candidate.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null);
      }
    }
  }
  return [];
}

function readPath(record: Record<string, unknown>, path: string): unknown {
  let current: unknown = record;
  for (const segment of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function readStringField(record: Record<string, unknown>, path: string | undefined): string | null {
  if (!path) return null;
  const value = readPath(record, path);
  if (typeof value !== "string") return null;
  const trimmed = cleanWhitespace(value);
  return trimmed || null;
}

function readNumberField(record: Record<string, unknown>, path: string | undefined): number | null {
  if (!path) return null;
  const value = readPath(record, path);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) return Number(value);
  return null;
}

const DEFAULT_FIELD_MAP: Required<Pick<FieldMap, "title" | "url" | "heat" | "publishedAt" | "summary">> = {
  title: "title",
  url: "url",
  heat: "heat",
  publishedAt: "publishedAt",
  summary: "summary",
};

const genericJsonAdapter: JsonAdapter = (source, payload) => {
  const fieldMap: FieldMap = { ...DEFAULT_FIELD_MAP, ...(source.fieldMap ?? {}) };
  const entries = findEntryArray(payload);
  const items: FeedItem[] = [];
  for (const record of entries) {
    const title = readStringField(record, fieldMap.title);
    const url = readStringField(record, fieldMap.url);
    if (!title || !url || !isHttpUrl(url)) continue;
    const heat = readNumberField(record, fieldMap.heat);
    const heatLabel = heat == null ? null : (fieldMap.heatLabel ? fieldMap.heatLabel.replace("{heat}", String(heat)) : `${heat}↑`);
    const summary = stripHtml(readStringField(record, fieldMap.summary), 300) ?? null;
    const publishedAt = toDate(readStringField(record, fieldMap.publishedAt));
    items.push({
      id: makeItemId(source.id, url),
      title,
      url,
      sourceId: source.id,
      group: source.group,
      heat,
      heatLabel,
      publishedAt,
      summary,
    });
  }
  return items;
};

export async function fetchJsonSource(source: SourceConfig): Promise<FeedItem[]> {
  const headers: Record<string, string> = {};
  if (source.id === "semantic-scholar") {
    const apiKey = process.env.S2_API_KEY?.trim();
    if (apiKey) headers["x-api-key"] = apiKey;
  }
  const payload = await fetchJson<unknown>(source.url, { headers, timeoutMs: LONG_TIMEOUT_MS });
  const adapter = jsonAdapters[source.id] ?? genericJsonAdapter;
  return adapter(source, payload);
}

// ── html：trendshift ─────────────────────────────────────────
// 首页是 Next.js SSR，榜单数据内嵌在 RSC payload 里，用正则提取条目对象。
interface TrendshiftEntry {
  rank?: number;
  full_name?: string;
  repository_description?: string;
  repository_stars_gained?: number;
}

export async function fetchTrendshift(source: SourceConfig): Promise<FeedItem[]> {
  const html = await fetchTextWithRetry(source.url, { timeoutMs: LONG_TIMEOUT_MS });
  // 榜单数据内嵌在 Next.js RSC payload 里，引号以 \" 形式转义，先还原再提取
  const unescaped = html.replace(/\\"/g, '"');
  const entries: TrendshiftEntry[] = [];
  const objectPattern = /\{[^{}]*"full_name":"[^"]+"[^{}]*\}/g;
  for (const match of unescaped.matchAll(objectPattern)) {
    try {
      entries.push(JSON.parse(match[0]) as TrendshiftEntry);
    } catch {
      // 被截断或含未转义字符的匹配块，跳过
    }
  }
  return entries
    .filter((entry) => entry.full_name)
    .map((entry) => {
      const url = `https://github.com/${entry.full_name}`;
      const gained = entry.repository_stars_gained ?? null;
      return {
        id: makeItemId(source.id, url),
        title: entry.full_name!,
        url,
        sourceId: source.id,
        group: source.group,
        heat: gained,
        heatLabel: gained != null ? `+${gained}↑` : null,
        publishedAt: null,
        summary: entry.repository_description?.trim() || null,
      };
    });
}

// ── html：hotrepo ────────────────────────────────────────────
// Nuxt SSR：榜单 JSON 在 <script id="__NUXT_DATA__"> 里，是 devalue 风格的扁平数组（对象字段值 = 数组下标引用）
const NUXT_HYDRATION_MARKERS = new Set([
  "ShallowReactive",
  "Reactive",
  "ShallowRef",
  "Ref",
  "EmptyRef",
  "EmptyShallowRef",
  "EmptyReactive",
  "Set",
  "Map",
  "Date",
  "BigInt",
  "RegExp",
  "NuxtError",
]);

const NUXT_NEGATIVE_SPECIALS: Record<string, unknown> = {
  "-1": undefined,
  "-2": Number.NaN,
  "-3": Number.POSITIVE_INFINITY,
  "-4": Number.NEGATIVE_INFINITY,
  "-5": -0,
};

function parseNuxtPayload(html: string): unknown {
  const match = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("hotrepo 页面未找到 __NUXT_DATA__ 数据块");
  const rawValues = JSON.parse(match[1]) as unknown[];
  const cache = new Map<number, unknown>();
  const resolving = new Set<number>();

  const resolveValue = (value: unknown): unknown => {
    if (typeof value === "number") return resolveRef(value);
    return value;
  };

  const resolveRef = (index: number): unknown => {
    if (index < 0) return NUXT_NEGATIVE_SPECIALS[String(index)];
    if (!Number.isInteger(index) || index >= rawValues.length) return undefined;
    if (cache.has(index)) return cache.get(index);
    const raw = rawValues[index];
    if (raw === null || typeof raw !== "object") return raw;
    if (resolving.has(index)) return undefined;
    resolving.add(index);
    let resolved: unknown;
    if (Array.isArray(raw)) {
      if (typeof raw[0] === "string" && NUXT_HYDRATION_MARKERS.has(raw[0])) {
        resolved = raw.length > 1 ? resolveValue(raw[1]) : undefined;
      } else {
        resolved = raw.map(resolveValue);
      }
    } else {
      const record: Record<string, unknown> = {};
      for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
        record[key] = resolveValue(entry);
      }
      resolved = record;
    }
    resolving.delete(index);
    cache.set(index, resolved);
    return resolved;
  };

  return resolveRef(0);
}

interface HotrepoBoardItem {
  full_name?: string;
  position?: number;
  description?: string;
  stars?: number;
  stars_gained?: number;
  insight?: { one_liner?: string };
}

interface HotrepoBoard {
  period?: string;
  items?: HotrepoBoardItem[];
}

function findHotrepoBoard(node: unknown, depth = 0): HotrepoBoard | null {
  if (!node || typeof node !== "object" || depth > 10) return null;
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = findHotrepoBoard(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  if (Array.isArray(record.items)) {
    const items = record.items as HotrepoBoardItem[];
    if (items.some((item) => item && item.full_name && item.stars_gained != null)) {
      return { period: typeof record.period === "string" ? record.period : undefined, items };
    }
  }
  for (const value of Object.values(record)) {
    const found = findHotrepoBoard(value, depth + 1);
    if (found) return found;
  }
  return null;
}

export async function fetchHotrepo(source: SourceConfig): Promise<FeedItem[]> {
  const html = await fetchTextWithRetry(source.url, { timeoutMs: LONG_TIMEOUT_MS });
  const board = findHotrepoBoard(parseNuxtPayload(html));
  if (!board?.items) throw new Error("hotrepo 页面未解析到榜单数据");
  const items: FeedItem[] = [];
  for (const entry of board.items) {
    if (!entry.full_name) continue;
    const url = `https://github.com/${entry.full_name}`;
    const gained = entry.stars_gained ?? null;
    items.push({
      id: makeItemId(source.id, url),
      title: entry.full_name,
      url,
      sourceId: source.id,
      group: source.group,
      heat: gained,
      heatLabel: gained != null ? `+${gained}↑` : null,
      publishedAt: null,
      summary: entry.insight?.one_liner?.trim() || entry.description?.trim() || null,
    });
  }
  return items;
}

// ── html：aibase ─────────────────────────────────────────────
function parseChineseRelativeTime(label: string, nowMs: number): string | null {
  const compactLabel = label.replace(/\s+/g, "");
  if (compactLabel === "昨天") return new Date(nowMs - 86_400_000).toISOString();
  if (compactLabel === "前天") return new Date(nowMs - 2 * 86_400_000).toISOString();
  const match = compactLabel.match(/(\d+)(分钟|小时|天)前/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unitMs = match[2] === "分钟" ? 60_000 : match[2] === "小时" ? 3_600_000 : 86_400_000;
  return new Date(nowMs - amount * unitMs).toISOString();
}

export async function fetchAibase(source: SourceConfig): Promise<FeedItem[]> {
  const html = await fetchTextWithRetry(source.url, { timeoutMs: LONG_TIMEOUT_MS });
  const nowMs = Date.now();
  const items: FeedItem[] = [];
  const cardPattern = /<a[^>]*href="(\/news\/\d+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const match of html.matchAll(cardPattern)) {
    const inner = match[2];
    const titleMatch = inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/);
    if (!titleMatch) continue;
    const title = cleanWhitespace(decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, " ")));
    if (!title) continue;
    let url: string;
    try {
      url = new URL(match[1], source.url).toString();
    } catch {
      continue;
    }
    const summaryMatch = inner.match(/<div class="[^"]*line-clamp-2[^"]*">([\s\S]*?)<\/div>/);
    const summary = summaryMatch
      ? stripHtml(summaryMatch[1], 300) ?? null
      : null;
    const timeMatch = inner.match(/<span[^>]*>([^<]+)<\/span>/);
    const publishedAt = timeMatch ? parseChineseRelativeTime(timeMatch[1], nowMs) : null;
    items.push({
      id: makeItemId(source.id, url),
      title,
      url,
      sourceId: source.id,
      group: source.group,
      heat: null,
      heatLabel: null,
      publishedAt,
      summary,
    });
  }
  return items;
}

// ── html：ai-bot ─────────────────────────────────────────────
// 页面按 <div class="news-date">12月18·周五</div> 分段，每段内多个 <div class="news-item">…
function parseChineseMonthDay(label: string, nowMs: number): string | null {
  const match = label.match(/(\d{1,2})月(\d{1,2})/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const shanghaiNow = new Date(nowMs + 8 * 3_600_000);
  let year = shanghaiNow.getUTCFullYear();
  // 北京时间当天 00:00 的 UTC 时间戳
  let timestamp = Date.UTC(year, month - 1, day) - 8 * 3_600_000;
  if (timestamp > nowMs + 2 * 86_400_000) {
    year -= 1;
    timestamp = Date.UTC(year, month - 1, day) - 8 * 3_600_000;
  }
  return new Date(timestamp).toISOString();
}

export async function fetchAiBot(source: SourceConfig): Promise<FeedItem[]> {
  const html = await fetchTextWithRetry(source.url, { timeoutMs: LONG_TIMEOUT_MS });
  const nowMs = Date.now();
  const dateMarkers: Array<{ index: number; publishedAt: string | null }> = [];
  for (const match of html.matchAll(/<div class="news-date">([^<]+)<\/div>/g)) {
    dateMarkers.push({ index: match.index ?? 0, publishedAt: parseChineseMonthDay(match[1], nowMs) });
  }
  const items: FeedItem[] = [];
  const itemPattern = /<div class="news-item">([\s\S]*?)<\/div>\s*<\/div>/g;
  for (const match of html.matchAll(itemPattern)) {
    const block = match[1];
    const linkMatch = block.match(/<h2><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>/);
    if (!linkMatch) continue;
    let url: string;
    try {
      url = new URL(decodeHtmlEntities(linkMatch[1]).trim(), source.url).toString();
    } catch {
      continue;
    }
    if (!isHttpUrl(url)) continue;
    const title = cleanWhitespace(decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, " ")));
    if (!title) continue;
    const summaryMatch = block.match(/<p class="text-muted text-sm">([\s\S]*?)<\/p>/);
    const summary = summaryMatch ? stripHtml(summaryMatch[1], 300) ?? null : null;
    const blockIndex = match.index ?? 0;
    let publishedAt: string | null = null;
    for (const marker of dateMarkers) {
      if (marker.index < blockIndex) publishedAt = marker.publishedAt;
      else break;
    }
    items.push({
      id: makeItemId(source.id, url),
      title,
      url,
      sourceId: source.id,
      group: source.group,
      heat: null,
      heatLabel: null,
      publishedAt,
      summary,
    });
  }
  return items;
}

// ── html：github.com/trending ────────────────────────────────
// 静态 SSR HTML，每个仓库一个 <article class="Box-row">，无反爬
interface TrendingRepo {
  fullName: string | null;
  description: string | null;
  totalStars: string | null;
  starsToday: string | null;
  language: string | null;
}

function parseTrendingArticle(articleHtml: string): TrendingRepo {
  const stripTags = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

  const repoMatch = articleHtml.match(/<h2[^>]*>\s*<a[^>]+href="(\/[^"]+)"[^>]*>/);
  const fullName = repoMatch ? repoMatch[1].replace(/^\//, "").split("?")[0] : null;

  const descMatch = articleHtml.match(/<p class="col-9[^"]*">\s*([\s\S]*?)<\/p>/);
  const description = descMatch ? stripTags(descMatch[1]) : null;

  const starsMatch = articleHtml.match(
    /<a[^>]+href="\/[^"]+\/stargazers"[^>]*>([\s\S]*?)<\/a>/,
  );
  const totalStars = starsMatch ? stripTags(starsMatch[1]).replace(/,/g, "") : null;

  const todayMatch = articleHtml.match(/([\d,]+)\s+stars today/);
  const starsToday = todayMatch ? todayMatch[1].replace(/,/g, "") : null;

  const langMatch = articleHtml.match(/itemprop="programmingLanguage">([^<]+)</);
  const language = langMatch ? langMatch[1].trim() : null;

  return { fullName, description, totalStars, starsToday, language };
}

export async function fetchGithubTrending(source: SourceConfig): Promise<FeedItem[]> {
  const html = await fetchTextWithRetry(source.url, { timeoutMs: LONG_TIMEOUT_MS });
  const items: FeedItem[] = [];
  for (const article of html.split('<article class="Box-row">').slice(1)) {
    const repo = parseTrendingArticle(article);
    if (!repo.fullName) continue;
    const url = `https://github.com/${repo.fullName}`;
    const gained = repo.starsToday ? Number(repo.starsToday) : null;
    items.push({
      id: makeItemId(source.id, url),
      title: repo.fullName,
      url,
      sourceId: source.id,
      group: source.group,
      heat: gained != null && Number.isFinite(gained) ? gained : null,
      heatLabel: gained != null && Number.isFinite(gained) ? `+${gained} stars today` : null,
      publishedAt: null,
      summary: repo.description ?? null,
    });
  }
  return items;
}

const htmlFetchers: Record<string, (source: SourceConfig) => Promise<FeedItem[]>> = {
  "github-trending": fetchGithubTrending,
  trendshift: fetchTrendshift,
  hotrepo: fetchHotrepo,
  aibase: fetchAibase,
  "ai-bot": fetchAiBot,
};

export function fetchHtmlSource(source: SourceConfig): Promise<FeedItem[]> {
  const fetcher = htmlFetchers[source.id];
  if (!fetcher) return Promise.reject(new Error(`html 源 ${source.id} 解析器未实现`));
  return fetcher(source);
}

export function fetchSourceItems(source: SourceConfig): Promise<FeedItem[]> {
  switch (source.type) {
    case "rss":
    case "rsshub":
      return fetchRss(source);
    case "json":
      return fetchJsonSource(source);
    case "html":
      return fetchHtmlSource(source);
    default:
      return Promise.reject(new Error(`未知源类型 ${String(source.type)}`));
  }
}
