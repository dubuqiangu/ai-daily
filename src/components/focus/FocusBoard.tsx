import { useMemo, useState, type CSSProperties } from "react";
import { ArrowUpRight, CalendarRange, Info, Target } from "lucide-react";
import { FocusPeriodSwitch } from "@/components/focus/FocusPeriodSwitch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sourceColor } from "@/lib/data";
import { decodeHtmlEntities } from "@/lib/format";
import type {
  FocusBoard as FocusBoardData,
  FocusEntry,
  FocusPeriod,
  FocusReason,
} from "@/lib/focus";
import type { SourceInfo } from "@/lib/types";
import { isSafeExternalUrl } from "@/lib/url";
import { cn } from "@/lib/utils";

const PERIOD_TITLES: Record<FocusPeriod, string> = {
  daily: "今日聚焦",
  weekly: "本周聚焦",
  monthly: "本月聚焦",
};

const FOCUS_RULE_NOTE =
  "同一事件只留 1 条（同一链接，或标题高度相似的多篇报道合并）；按源内名次分、多来源共现、持续在榜与时效综合排序，并保证每组都有代表。这不是原始热度榜。";

/** 「怎么选出」展开项：每项口径与 src/lib/focus.ts 的常量一一对应，不写没有依据的数字 */
const FOCUS_SCORE_RULES: { label: string; detail: string }[] = [
  {
    label: "热度分 0–60",
    detail: "窗口内单日最高源内名次分 × 0.6；没有名次分的来源记 0，不伪造热度。",
  },
  {
    label: "共现分 0–30",
    detail: "每多 1 家独立来源 / 机构 +10（同一厂商官网与视频算 1 家），上限 30。",
  },
  {
    label: "持续分 0–20",
    detail: "周榜 / 月榜多天在榜时每多 1 天 +4，上限 20；日榜不计。",
  },
  {
    label: "首发分 0–10",
    detail: "官方动态一手发布、且被其他分组的来源报道。",
  },
  {
    label: "时效分 0–10",
    detail: "24 小时内（或未注明发布时间）满分，每多 1 天 −3；月榜不计。",
  },
  {
    label: "配额",
    detail: "每组保底 1 条、上限 3 条，同一来源最多 2 条。",
  },
  {
    label: "合并",
    detail:
      "标题近重复阈值 0.6：同厂商官网与视频、同一来源跨天近重复标题都会合并；版本号冲突（如 5.6 与 5.7）或 GitHub 仓库不合并。",
  },
];

interface FocusBoardProps {
  boards: Record<FocusPeriod, FocusBoardData>;
  sources: SourceInfo[];
  /** 相对时间基准（generatedAt）；保留给后续展示，当前条目行不显示相对时间 */
  nowIso?: string;
}

/** 标题旁的范围徽章：日榜给归档日期，周 / 月榜给窗口天数，归档不足时如实标出已有天数 */
function rangeLabel(board: FocusBoardData): string {
  if (board.period === "daily") {
    return board.anchorDate ? `${board.anchorDate} 归档` : "暂无归档";
  }
  const base = `近 ${board.windowDays} 天`;
  return board.days.length < board.windowDays
    ? `${base} · 已有 ${board.days.length} 天归档`
    : base;
}

/** 理由 chip 文案：与 FocusReason 一一对应 */
function reasonLabel(reason: FocusReason, entry: FocusEntry, period: FocusPeriod): string {
  switch (reason) {
    case "multi-source":
      return `${entry.sourceCount} 家来源报道`;
    case "top-of-source":
      return period === "daily" ? "今日源内第 1" : "源内第 1";
    case "persistent":
      return `在榜 ${entry.daysOn} 天`;
    case "official-first":
      return "官方首发";
    case "fresh":
      return "24 小时内";
  }
}

/**
 * 信息聚焦榜：今日 / 本周 / 本月三档分段切换，构建期预计算，不随信息源隐藏与已读状态变化。
 * - 同一事件合并为一条，按聚焦分排序并保证每组有代表；条目上不显示聚焦分数字。
 * - 右侧小徽章仍是各来源自己的原始热度，只作参考、不跨来源比较；无热度的条目不显示徽章。
 * - 外链统一 _blank + rel="noopener noreferrer"，并带「（新窗口）」/「在新窗口打开」提示；非法地址回退纯文本。
 */
export function FocusBoard({ boards, sources }: FocusBoardProps) {
  const [period, setPeriod] = useState<FocusPeriod>("daily");
  const board = boards[period] ?? boards.daily;
  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  const days = board?.days ?? [];
  const entries = board?.entries ?? [];
  const isEmpty = days.length === 0 || entries.length === 0;
  const periodName = period === "weekly" ? "周榜" : "月榜";

  return (
    <section
      aria-label="信息聚焦"
      className="reveal"
      style={{ "--reveal-delay": "80ms" } as CSSProperties}
    >
      <div className="mb-3">
        <p className="kicker flex items-center gap-2 text-[10px]">
          <span aria-hidden className="h-px w-4 bg-primary" />
          Focus · 信息聚焦
        </p>
        <h2 className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[20px] font-semibold sm:text-[22px]">
          <Target className="size-[18px] text-heat" aria-hidden />
          {PERIOD_TITLES[period]}
          <Badge
            variant="heat"
            className="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-primary/20 ring-inset"
          >
            {rangeLabel(board)}
          </Badge>
        </h2>

        {/* 周期切换（今日 / 本周 / 本月）与候选口径同排：桌面左右分布，移动端自动折行 */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <FocusPeriodSwitch value={period} onChange={setPeriod} />
          <p className="num text-[11px] leading-relaxed text-muted-foreground">
            候选 {board.candidateCount} 条 → 合并为 {board.clusterCount} 个事件 → 选出{" "}
            {board.entries.length} 条
          </p>
        </div>
      </div>

      {/* 口径说明：始终可见的一行 + 可展开的「怎么选出」；避免误读为跨来源原始热度榜 */}
      <div className="mb-3 rounded-lg border border-hairline-soft bg-surface-1/50 px-3 py-2">
        <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3 shrink-0 text-heat" aria-hidden />
          <span>{FOCUS_RULE_NOTE}</span>
        </p>
        <details className="group mt-1">
          <summary className="ms-5 inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-sm text-[11.5px] text-muted-foreground outline-none transition-colors select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-6">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              className="size-3 shrink-0 transition-transform group-open:rotate-90"
              aria-hidden
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
            怎么选出
          </summary>
          <ul className="ms-5 mt-1 space-y-1 border-l border-hairline-soft pl-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
            {FOCUS_SCORE_RULES.map((rule) => (
              <li key={rule.label}>
                <span className="font-medium text-ink-secondary">{rule.label}</span>：{rule.detail}
              </li>
            ))}
            <li>
              聚焦榜在构建期预先算好，不随信息源隐藏或已读状态变化；条目上不显示聚焦分数字。
            </li>
          </ul>
        </details>
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <CalendarRange className="size-4" aria-hidden />
          </span>
          {period === "daily" ? (
            <>
              <p>还没有可用的归档，聚焦榜暂时为空</p>
              <p className="mt-1 text-xs leading-relaxed">
                今日聚焦从最新一期归档里选出，归档生成后会自动出现在这里。
              </p>
            </>
          ) : (
            <>
              <p>
                {periodName}由每天的归档累计而成，目前只有{" "}
                <span className="num text-ink-secondary">{days.length}</span> 天归档
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 h-10 px-3 sm:h-8"
                onClick={() => setPeriod("daily")}
              >
                查看今日聚焦
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="hidden grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-hairline-soft px-4 py-2 sm:grid">
            <span className="kicker text-right text-[10px]" aria-hidden>
              #
            </span>
            <span className="kicker text-[10px]">事件</span>
            <span className="kicker text-[10px]">原始热度</span>
          </div>
          <ol>
            {entries.map((entry, index) => (
              <FocusEntryRow
                key={entry.id}
                entry={entry}
                rank={index + 1}
                period={period}
                sourceMap={sourceMap}
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

interface FocusEntryRowProps {
  entry: FocusEntry;
  rank: number;
  period: FocusPeriod;
  sourceMap: Map<string, SourceInfo>;
}

/**
 * 聚焦榜单条：名次 + 来源 / 理由 chips / 标题 / 摘要 / 相关报道 + 右侧原始热度小徽章。
 * 不显示聚焦分数字，也不带已读态（构建期快照）。
 */
function FocusEntryRow({ entry, rank, period, sourceMap }: FocusEntryRowProps) {
  const source = sourceMap.get(entry.sourceId);
  const itemSourceLabel = source?.label ?? entry.sourceId;
  const rawSite = source?.site?.trim();
  const safeSourceSite = rawSite && isSafeExternalUrl(rawSite) ? rawSite : null;
  const displayTitle = decodeHtmlEntities(entry.title);
  const displaySummary = entry.summary ? decodeHtmlEntities(entry.summary) : null;
  const safeUrl = isSafeExternalUrl(entry.url) ? entry.url.trim() : null;
  const heatLabel = entry.heat != null ? (entry.heatLabel ?? String(entry.heat)) : null;
  const reasons = entry.reasons.map((reason) => reasonLabel(reason, entry, period));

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

          {entry.related.length > 0 && (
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
                另有 {entry.related.length} 家来源报道
              </summary>
              <ul className="mt-1 space-y-1 border-l border-hairline-soft pl-2.5">
                {entry.related.map((related, relatedIndex) => {
                  const relatedSource = sourceMap.get(related.sourceId);
                  const relatedLabel = relatedSource?.label ?? related.sourceId;
                  const relatedTitle = decodeHtmlEntities(related.title);
                  const safeRelatedUrl = isSafeExternalUrl(related.url)
                    ? related.url.trim()
                    : null;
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
                      {safeRelatedUrl ? (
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
                        <span className="min-w-0 truncate text-ink-secondary">{relatedTitle}</span>
                      )}
                    </li>
                  );
                })}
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

export default FocusBoard;
