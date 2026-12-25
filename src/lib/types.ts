/** 数据契约见 docs/contract.md（v2）—— 前端只消费 latest.json 的形状 */
export type GroupId = "github" | "ai-news" | "official" | "papers" | "newsletter" | "cn";

export interface FeedItem {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  group: GroupId;
  /** 原生热度数值（star 增量 / points / upvotes / 点击），可空 */
  heat?: number | null;
  /** 源内名次分 0-100（第 1 名 100、第 2 名 90…），无 heat 或累计型源（heatMode: cumulative）时为 null */
  heatScore?: number | null;
  /** 展示用热度文案，可空 */
  heatLabel?: string | null;
  /** 同 URL 也被这些源收录（跨源去重后的附带信息） */
  matchedSources?: string[] | null;
  publishedAt: string | null;
  summary?: string | null;
  summarySource?: "feed" | "ai" | null;
}

export interface SourceInfo {
  id: string;
  label: string;
  group: GroupId;
  enabled: boolean;
  ok: boolean;
  /** 最终保留在 items[] 里的该源条目数（契约统一展示口径） */
  itemCount: number;
  /** 本轮抓到的原始条目数 */
  fetchedCount?: number;
  /** 仅 ok:false 时出现 */
  error?: string | null;
  /** 本轮抓取失败，沿用上一轮该源的条目 */
  stale?: boolean;
  /** 累计型指标（累计点击 / 被引）：条目保留 heat/heatLabel，但 heatScore=null，不参与名次分 */
  heatMode?: "cumulative" | null;
  /** 该来源的官网地址（http/https）；前端用 isSafeExternalUrl 守卫后才渲染成外链 */
  site?: string;
}

export interface FeedData {
  generatedAt: string;
  sources: SourceInfo[];
  items: FeedItem[];
}
