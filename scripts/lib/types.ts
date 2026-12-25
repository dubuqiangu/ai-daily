// 数据契约类型（见 docs/contract.md v2）
export type Group = "github" | "ai-news" | "official" | "papers" | "newsletter" | "cn";

export type SourceType = "rss" | "rsshub" | "json" | "html";

export interface FilterConfig {
  /** 只保留发布于最近 N 天的条目（仅对有 publishedAt 的条目生效） */
  maxAgeDays?: number;
  /** 任一关键词命中 title+summary 才保留（大小写不敏感，ASCII 关键词按词边界匹配） */
  includeKeywords?: string[];
  /** 任一关键词命中 title+summary 则丢弃 */
  excludeKeywords?: string[];
  /** true 时丢弃没有 publishedAt 的条目（榜单类条目默认保留） */
  skipUndated?: boolean;
}

/** genericJsonAdapter 的字段映射（点号路径，如 "paper.title"） */
export interface FieldMap {
  title?: string;
  url?: string;
  heat?: string;
  publishedAt?: string;
  summary?: string;
  /** 热度展示模板，{heat} 会被替换成数值，如 "被引 {heat}" */
  heatLabel?: string;
}

export type HeatMode = "rank" | "cumulative";

export interface SourceConfig {
  id: string;
  label: string;
  group: Group;
  type: SourceType;
  /** 抓取端点（RSS/API/HTML 页面） */
  url: string;
  /** 给用户点击跳转的官网/榜单页（http(s) URL，非 API/RSS 端点） */
  site: string;
  enabled: boolean;
  /** 引用 sources.yaml 顶层 filterPresets 里的预设 */
  filterPreset?: string;
  /** 源级过滤配置，覆盖 filterPreset 同名键 */
  filter?: FilterConfig;
  fieldMap?: FieldMap;
  /** cumulative = 累计型热度（累计点击/被引等），条目保留 heat/heatLabel 但 heatScore=null */
  heatMode?: HeatMode;
}

export interface SourcesFile {
  filterPresets?: Record<string, FilterConfig>;
  sources: SourceConfig[];
  daily: {
    outputDir: string;
    topPerGroup: number;
    aiSummary: { enabled: boolean };
  };
}

export interface FeedItem {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  group: Group;
  heat?: number | null;
  heatLabel?: string | null;
  /** 0-100 源内名次分；无 heat 的条目为 null */
  heatScore?: number | null;
  /** 同 URL 也被这些源收录（跨源去重后的附带信息） */
  matchedSources?: string[];
  publishedAt?: string | null;
  summary?: string | null;
  summarySource?: "feed" | "ai" | null;
}

export interface SourceStatus {
  id: string;
  label: string;
  group: Group;
  /** 源官网/榜单页，用于前端源名外链 */
  site: string;
  enabled: boolean;
  ok: boolean;
  /** 最终保留在 items[] 里的该源条目数（去重/截断/回填之后） */
  itemCount: number;
  /** 本轮抓到的原始条目数（0 表示抓取失败或 0 条） */
  fetchedCount: number;
  error?: string;
  /** 本轮抓取失败，沿用上一轮该源的条目 */
  stale?: boolean;
  /** 仅当源声明了 heatMode 时输出（契约 v2：cumulative 表示热度为累计型，不参与名次分） */
  heatMode?: HeatMode;
}

export interface LatestData {
  generatedAt: string;
  sources: SourceStatus[];
  items: FeedItem[];
}
