import { memo, type ReactNode } from "react";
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
  /** 覆盖右侧热度徽章的默认 title（周榜等场景给正确说明，避免误显示「该来源没有排名分数」） */
  heatTitle?: string;
  /** 右侧主徽章（如周榜「累计 N 分」/「未计分」）；有值时原始热度徽章改为次要样式并排在它下方 */
  scoreBadge?: ReactNode;
  /** 追加在元信息行里的标记（如周榜「上榜 N 天」），排在来源与时间之间 */
  metaBadge?: ReactNode;
}

/**
 * 通用条目行：左侧名次（可选）+ 中间来源/标题/摘要 + 右侧热度徽章。
 * 元信息换行只在自身行内，标题与右上箭头是同一行的独立弹性项，不会错位换行。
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
  heatTitle,
  scoreBadge,
  metaBadge,
}: ItemRowProps) {
  const heat = heatText(item);
  const resolvedHeatTitle =
    heatTitle ??
    (item.heatScore == null
      ? "该来源没有排名分数（如累计型指标），只展示原始热度"
      : "该来源自己的原始热度指标，不同来源不可直接比较");
  const time = nowIso ? relativeTime(item.publishedAt, nowIso) : item.publishedAt ? formatShort(item.publishedAt) : null;
  const displayTitle = decodeHtmlEntities(item.title);
  const displaySummary = item.summary ? decodeHtmlEntities(item.summary) : null;
  const matchedSources = (item.matchedSources ?? []).filter(Boolean);
  const matchedLabels = matchedSources.map((sourceId) => sourceLabel(sourceId));
  const safeItemUrl = isSafeExternalUrl(item.url) ? item.url.trim() : null;
  const safeSourceSite = sourceSite && isSafeExternalUrl(sourceSite) ? sourceSite.trim() : null;
  const hasRank = rank !== undefined;
  const hasHeat = Boolean(heat);
  const hasScoreBadge = scoreBadge != null;
  const hasTrailing = hasHeat || hasScoreBadge;

  return (
    <div
      className={cn(
        "group relative block transition-colors hover:bg-surface-2/70",
        read && "opacity-60",
      )}
    >
      {/* 悬停时的左侧强调线：给列表一点终端感，不喧宾夺主 */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-2.5 left-0 w-[2px] rounded-full bg-primary opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      />
      <div
        className={cn(
          "grid items-start gap-x-3 px-4 py-3.5",
          hasRank && hasTrailing && "grid-cols-[28px_minmax(0,1fr)_auto]",
          hasRank && !hasTrailing && "grid-cols-[28px_minmax(0,1fr)]",
          !hasRank && hasTrailing && "grid-cols-[minmax(0,1fr)_auto]",
          !hasRank && !hasTrailing && "grid-cols-[minmax(0,1fr)]",
        )}
      >
        {hasRank && (
          <span
            className={cn(
              "num pt-px text-right text-[13px] leading-5 font-semibold tracking-[-0.02em]",
              rank! <= 3 ? "text-heat" : "text-ink-tertiary",
            )}
          >
            {String(rank).padStart(2, "0")}
          </span>
        )}

        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] leading-4 text-muted-foreground">
            {safeSourceSite ? (
              <a
                href={safeSourceSite}
                target="_blank"
                rel="noopener noreferrer"
                title={`打开 ${itemSourceLabel} 官网（新窗口）`}
                className="relative z-10 inline-flex min-w-0 items-center gap-1.5 rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sourceColor }}
                />
                <span className="truncate">{itemSourceLabel}</span>
                <ArrowUpRight aria-hidden className="size-2.5 shrink-0 opacity-50" />
              </a>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1.5" title={`来源：${itemSourceLabel}`}>
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sourceColor }}
                />
                <span className="truncate">{itemSourceLabel}</span>
              </span>
            )}
            {matchedSources.length > 0 && (
              <span
                className="shrink-0 rounded-full border border-hairline-soft bg-surface-2 px-1.5 py-px text-[10px] leading-4 text-muted-foreground"
                title={`同时被这些来源收录：${matchedLabels.join("、")}`}
              >
                +{matchedSources.length} 源
              </span>
            )}
            {metaBadge}
            {time ? (
              <span
                className="num shrink-0"
                title={item.publishedAt ? `发布于 ${formatFull(item.publishedAt)}（UTC+8）` : undefined}
              >
                {time}
              </span>
            ) : (
              <span
                className="shrink-0 rounded-full border border-hairline-soft bg-surface-2 px-1.5 py-px text-[10px] leading-4 text-muted-foreground"
                title={item.publishedAt ? undefined : "该来源未提供发布时间"}
              >
                未注明时间
              </span>
            )}
          </div>

          <h3 className="mt-1.5 text-[14.5px] leading-snug font-medium text-foreground">
            {safeItemUrl ? (
              <a
                href={safeItemUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onOpen(item.id)}
                className="rounded-sm outline-none transition-colors after:absolute after:inset-0 group-hover:text-heat focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {displayTitle}
                <ArrowUpRight
                  aria-hidden
                  className="ms-1 inline-block size-3.5 -translate-y-px align-baseline text-ink-tertiary opacity-50 transition-colors duration-150 group-hover:text-heat group-hover:opacity-100"
                />
              </a>
            ) : (
              displayTitle
            )}
          </h3>

          {item.summary && (
            <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.65] text-muted-foreground">
              {item.summarySource === "ai" && (
                <span
                  className="relative -top-px me-1.5 inline-block rounded-[4px] border border-primary/25 bg-primary/10 px-1 align-baseline text-[9.5px] leading-4 font-semibold tracking-[0.08em] text-heat uppercase"
                  title="由 AI 生成的摘要"
                >
                  AI
                </span>
              )}
              {displaySummary}
            </p>
          )}
        </div>

        {hasScoreBadge ? (
          <div className="mt-px flex shrink-0 flex-col items-end gap-1">
            {scoreBadge}
            {hasHeat && (
              <Badge
                variant="secondary"
                className="num h-5 shrink-0 rounded-md px-1.5 py-0 text-[10px] font-normal"
                title={resolvedHeatTitle}
              >
                {heat}
              </Badge>
            )}
          </div>
        ) : (
          hasHeat && (
            <Badge
              variant="heat"
              className="num mt-px h-5 shrink-0 px-1.5 py-0 font-medium"
              title={resolvedHeatTitle}
            >
              {heat}
            </Badge>
          )
        )}
      </div>
    </div>
  );
});
