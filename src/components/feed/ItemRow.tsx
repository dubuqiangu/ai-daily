import { memo } from "react";
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { sourceLabel } from "@/lib/data";
import { decodeHtmlEntities, formatFull, formatShort, heatText, relativeTime } from "@/lib/format";
import type { FeedItem } from "@/lib/types";
import { isSafeExternalUrl } from "@/lib/url";
import { cn } from "@/lib/utils";

export interface ItemRowProps {
  item: FeedItem;
  sourceLabel: string;
  sourceColor: string;
  /** 来源官网地址；有且合法时来源名渲染成外链 */
  sourceSite?: string | null;
  /** 榜单名次（Top 榜用），从 1 开始 */
  rank?: number;
  read: boolean;
  onOpen: (itemId: string) => void;
  /** 相对时间基准（传 generatedAt）；缺省时退化为裸时间戳 */
  nowIso?: string;
}

function rankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-heat text-primary-foreground";
  if (rank === 2) return "bg-heat/70 text-primary-foreground";
  if (rank === 3) return "bg-heat/40 text-foreground";
  return "bg-muted text-muted-foreground";
}

/**
 * 通用条目行：来源色点 + 来源名（外链官网）+ 标题（外链原文）+ 摘要 + 相对时间 + 热度徽章。
 * 整行点击区域由标题链接的 ::after 铺满（source anchor 提到更高层级，避免被覆盖）；
 * 来源名是独立的官网链接，和原文链接互不嵌套。
 */
export const ItemRow = memo(function ItemRow({
  item,
  sourceLabel: itemSourceLabel,
  sourceColor,
  sourceSite,
  rank,
  read,
  onOpen,
  nowIso,
}: ItemRowProps) {
  const heat = heatText(item);
  const heatTitle =
    item.heatScore == null
      ? "该来源没有排名分数（如累计型指标），只展示原始热度"
      : "该来源自己的原始热度指标，不同来源不可直接比较";
  const time = nowIso ? relativeTime(item.publishedAt, nowIso) : item.publishedAt ? formatShort(item.publishedAt) : null;
  const displayTitle = decodeHtmlEntities(item.title);
  const displaySummary = item.summary ? decodeHtmlEntities(item.summary) : null;
  const matchedSources = (item.matchedSources ?? []).filter(Boolean);
  const matchedLabels = matchedSources.map((sourceId) => sourceLabel(sourceId));
  const safeItemUrl = isSafeExternalUrl(item.url) ? item.url.trim() : null;
  const safeSourceSite = sourceSite && isSafeExternalUrl(sourceSite) ? sourceSite.trim() : null;

  return (
    <div
      className={cn(
        "group relative block rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50",
        read && "opacity-55",
      )}
    >
      <div className="flex items-baseline gap-2.5">
        {rank !== undefined && (
          <span
            className={cn(
              "num inline-flex size-5 shrink-0 translate-y-0.5 items-center justify-center rounded text-[11px] font-bold",
              rankBadgeClass(rank),
            )}
          >
            {rank}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
            {safeSourceSite ? (
              <a
                href={safeSourceSite}
                target="_blank"
                rel="noopener noreferrer"
                title={`打开 ${itemSourceLabel} 官网（新窗口）`}
                className="relative z-10 inline-flex min-w-0 items-center gap-1.5 rounded-sm outline-none transition-colors hover:text-foreground hover:underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: sourceColor }} />
                <span className="truncate">{itemSourceLabel}</span>
                <ArrowUpRight aria-hidden className="size-2.5 shrink-0 opacity-60" />
              </a>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1.5" title={`来源：${itemSourceLabel}`}>
                <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: sourceColor }} />
                <span className="truncate">{itemSourceLabel}</span>
              </span>
            )}
            {matchedSources.length > 0 && (
              <span
                className="shrink-0 text-[11px] text-muted-foreground/80"
                title={`同时被这些来源收录：${matchedLabels.join("、")}`}
              >
                +{matchedSources.length} 源
              </span>
            )}
            {time ? (
              <span
                className="num shrink-0"
                title={item.publishedAt ? `发布于 ${formatFull(item.publishedAt)}（UTC+8）` : undefined}
              >
                {time}
              </span>
            ) : (
              <span
                className="shrink-0 rounded bg-muted/70 px-1 py-px text-[10px] text-muted-foreground/80"
                title={item.publishedAt ? undefined : "该来源未提供发布时间"}
              >
                未注明时间
              </span>
            )}
            {heat && (
              <Badge variant="heat" className="num ml-auto shrink-0 font-semibold" title={heatTitle}>
                {heat}
              </Badge>
            )}
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm leading-snug font-medium text-foreground transition-colors group-hover:text-heat">
            {safeItemUrl ? (
              <a
                href={safeItemUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onOpen(item.id)}
                className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {displayTitle}
                <ArrowUpRight
                  aria-hidden
                  className="ms-0.5 inline-block size-3 -translate-y-px align-baseline text-muted-foreground/50 transition-colors group-hover:text-heat"
                />
              </a>
            ) : (
              displayTitle
            )}
          </h3>
          {item.summary && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {item.summarySource === "ai" && (
                <span
                  className="relative -top-px me-1 inline-block rounded border border-border/80 px-1 text-[9px] leading-4 font-semibold tracking-wide text-muted-foreground/90 uppercase"
                  title="由 AI 生成的摘要"
                >
                  AI
                </span>
              )}
              {displaySummary}
            </p>
          )}
        </div>
      </div>
    </div>
  );
});
