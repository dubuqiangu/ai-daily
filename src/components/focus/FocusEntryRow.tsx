import { ArrowUpRight } from "lucide-react";
import { reasonLabel } from "@/components/focus/focus-rules";
import { Badge } from "@/components/ui/badge";
import { sourceColor } from "@/lib/data";
import { decodeHtmlEntities } from "@/lib/format";
import type { FocusEntry, FocusPeriod } from "@/lib/focus";
import type { SourceInfo } from "@/lib/types";
import { isSafeExternalUrl } from "@/lib/url";
import { cn } from "@/lib/utils";

export interface FocusEntryRowProps {
  entry: FocusEntry;
  rank: number;
  period: FocusPeriod;
  sourceMap: Map<string, SourceInfo>;
}

/**
 * 聚焦榜单条：名次 + 来源 / 理由 chips / 标题 / 摘要 / 相关报道 + 右侧原始热度小徽章。
 * 不显示聚焦分数字，也不带已读态（构建期快照）。
 * 相关报道按机构集合展开：仅同链接收录（title / url 为 null）时只标「同链接收录」，不加链接。
 */
export function FocusEntryRow({ entry, rank, period, sourceMap }: FocusEntryRowProps) {
  const source = sourceMap.get(entry.sourceId);
  const itemSourceLabel = source?.label ?? entry.sourceId;
  const rawSite = source?.site?.trim();
  const safeSourceSite = rawSite && isSafeExternalUrl(rawSite) ? rawSite : null;
  const displayTitle = decodeHtmlEntities(entry.title);
  const displaySummary = entry.summary ? decodeHtmlEntities(entry.summary) : null;
  const safeUrl = isSafeExternalUrl(entry.url) ? entry.url.trim() : null;
  const heatLabel = entry.heat != null ? (entry.heatLabel ?? String(entry.heat)) : null;
  const reasons = entry.reasons.map((reason) => reasonLabel(reason, entry, period));
  const hiddenRelatedCount = Math.max(0, entry.relatedTotal - entry.related.length);

  return (
    <li className="relative border-b border-hairline-soft last:border-b-0">
      <div className="group relative grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-2.5 px-4 py-3.5 transition-colors hover:bg-surface-2/70 sm:grid-cols-[28px_minmax(0,1fr)_auto] sm:gap-x-3">
        {/* 悬停时的左侧强调线：与全站热门榜同一套终端感 */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-2.5 left-0 w-[2px] rounded-full bg-primary opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        />
        <span
          className={cn(
            "num pt-px text-right text-[13px] leading-5 font-semibold tracking-[-0.02em]",
            rank <= 3 ? "text-heat" : "text-ink-tertiary",
          )}
        >
          {String(rank).padStart(2, "0")}
        </span>

        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] leading-4 text-muted-foreground">
            {safeSourceSite ? (
              <a
                href={safeSourceSite}
                target="_blank"
                rel="noopener noreferrer"
                title={`打开 ${itemSourceLabel} 官网（新窗口）`}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sourceColor(entry.sourceId) }}
                />
                <span className="truncate">{itemSourceLabel}</span>
                <ArrowUpRight aria-hidden className="size-2.5 shrink-0 opacity-50" />
              </a>
            ) : (
              <span
                className="inline-flex min-w-0 items-center gap-1.5"
                title={`来源：${itemSourceLabel}`}
              >
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sourceColor(entry.sourceId) }}
                />
                <span className="truncate">{itemSourceLabel}</span>
              </span>
            )}
            {reasons.map((label) => (
              <span
                key={label}
                className="shrink-0 rounded-full border border-hairline-soft bg-surface-2 px-1.5 py-px text-[10px] leading-4 text-ink-secondary"
              >
                {label}
              </span>
            ))}
          </div>

          <h3 className="mt-1.5 text-[14.5px] leading-snug font-medium text-foreground">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`在新窗口打开原文：${displayTitle}`}
                className="rounded-sm outline-none transition-colors hover:text-heat focus-visible:ring-2 focus-visible:ring-ring/50"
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

          {displaySummary && (
            <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.65] text-muted-foreground">
              {displaySummary}
            </p>
          )}

          {entry.relatedTotal > 0 && (
            <details className="group/related mt-2">
              <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-sm text-[11.5px] text-muted-foreground outline-none transition-colors select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-6">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  className="size-3 shrink-0 transition-transform group-open/related:rotate-90"
                  aria-hidden
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
                另有 {entry.relatedTotal} 家来源报道
              </summary>
              <ul className="mt-1 space-y-1 border-l border-hairline-soft pl-2.5">
                {entry.related.map((related, relatedIndex) => {
                  const relatedSource = sourceMap.get(related.sourceId);
                  const relatedLabel = relatedSource?.label ?? related.sourceId;
                  const relatedTitle = related.title ? decodeHtmlEntities(related.title) : null;
                  const safeRelatedUrl =
                    related.url && isSafeExternalUrl(related.url) ? related.url.trim() : null;
                  return (
                    <li
                      key={`${related.sourceId}-${relatedIndex}`}
                      className="flex min-w-0 items-baseline gap-1.5 text-[11.5px] leading-relaxed"
                    >
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                        <span
                          aria-hidden
                          className="size-1 shrink-0 rounded-full"
                          style={{ backgroundColor: sourceColor(related.sourceId) }}
                        />
                        {relatedLabel}
                      </span>
                      {relatedTitle && safeRelatedUrl ? (
                        <a
                          href={safeRelatedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`在新窗口打开原文：${relatedTitle}`}
                          className="min-w-0 truncate rounded-sm text-ink-secondary outline-none transition-colors hover:text-heat focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          {relatedTitle}
                        </a>
                      ) : (
                        <span className="min-w-0 truncate text-ink-tertiary">同链接收录</span>
                      )}
                    </li>
                  );
                })}
                {hiddenRelatedCount > 0 && (
                  <li className="text-[11.5px] leading-relaxed text-ink-tertiary">
                    其余 {hiddenRelatedCount} 家略
                  </li>
                )}
              </ul>
            </details>
          )}
        </div>

        {heatLabel && (
          <Badge
            variant="heat"
            className="num mt-px h-5 shrink-0 px-1.5 py-0 font-medium"
            title="该来源自己的原始热度，不同来源不可直接比较"
          >
            {heatLabel}
          </Badge>
        )}
      </div>
    </li>
  );
}
