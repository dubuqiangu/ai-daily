import { useId, useMemo, useState, type CSSProperties } from "react";
import { CalendarRange, Info, Target } from "lucide-react";
import { FocusEntryRow } from "@/components/focus/FocusEntryRow";
import { FocusPeriodSwitch } from "@/components/focus/FocusPeriodSwitch";
import {
  FOCUS_MIN_SCORE,
  FOCUS_PERIOD_TITLES,
  FOCUS_RULE_NOTE,
  FOCUS_SCORE_RULES,
  rangeLabel,
} from "@/components/focus/focus-rules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FocusBoard as FocusBoardData, FocusPeriod } from "@/lib/focus";
import type { SourceInfo } from "@/lib/types";
import { withBase } from "@/lib/url";

interface FocusBoardProps {
  boards: Record<FocusPeriod, FocusBoardData>;
  sources: SourceInfo[];
}

/**
 * 信息聚焦榜：今日 / 本周 / 本月三档分段切换，构建期预计算，不随信息源隐藏与已读状态变化。
 * - 同一事件合并为一条，按聚焦分排序并限制每组与同一来源的条数；只收聚焦分 ≥ 30 的条目，达标不足时榜单如实少于 8 / 10 / 12 条。
 * - 条目上不显示聚焦分数字；右侧小徽章仍是各来源自己的原始热度，只作参考、不跨来源比较。
 * - 外链统一 _blank + rel="noopener noreferrer"，并带「（新窗口）」/「在新窗口打开」提示；非法地址回退纯文本。
 * - 空态区分「还没有可用归档」与「有归档但没有达标条目」，并给出下一步按钮。
 */
export function FocusBoard({ boards, sources }: FocusBoardProps) {
  const [period, setPeriod] = useState<FocusPeriod>("daily");
  const panelId = useId();
  const board = boards[period] ?? boards.daily;
  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  const days = board?.days ?? [];
  const entries = board?.entries ?? [];
  const hasArchives = days.length > 0;
  const periodName = period === "weekly" ? "周榜" : "月榜";
  const minScoreNote = `聚焦榜只收聚焦分 ≥ ${FOCUS_MIN_SCORE} 的条目，不补低分条目`;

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
        {/* 范围徽章放在 h2 外：标题的可访问名就是「今日聚焦 / 本周聚焦 / 本月聚焦」 */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <h2 className="inline-flex items-center gap-1.5 text-[20px] font-semibold sm:text-[22px]">
            <Target className="size-[18px] text-heat" aria-hidden />
            {FOCUS_PERIOD_TITLES[period]}
          </h2>
          <Badge
            variant="heat"
            className="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-primary/20 ring-inset"
          >
            {rangeLabel(board)}
          </Badge>
        </div>

        {/* 周期切换（今日 / 本周 / 本月）与候选口径同排：桌面左右分布，移动端自动折行 */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <FocusPeriodSwitch value={period} onChange={setPeriod} panelId={panelId} />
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
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <details className="group">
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
                周榜 / 月榜按已有归档天数计算：归档不足 7 / 30 天时按实际天数统计，不补足窗口。
              </li>
              <li>
                聚焦榜在构建期预先算好，不随信息源隐藏或已读状态变化；条目上不显示聚焦分数字。
              </li>
            </ul>
          </details>
          <a
            href={withBase("/about/#about-focus")}
            target="_blank"
            rel="noopener noreferrer"
            title="完整口径与边界（关于本站，新窗口）"
            className="inline-flex min-h-8 items-center gap-0.5 rounded-sm text-[11.5px] text-muted-foreground underline decoration-hairline-strong underline-offset-2 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-6"
          >
            完整口径与边界
            <span aria-hidden className="text-[10px] opacity-60">
              ↗
            </span>
          </a>
        </div>
      </div>

      {entries.length > 0 ? (
        <div id={panelId} className="panel overflow-hidden">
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
      ) : (
        <div
          id={panelId}
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground"
        >
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <CalendarRange className="size-4" aria-hidden />
          </span>
          {!hasArchives ? (
            period === "daily" ? (
              <>
                <p>还没有可用的归档，聚焦榜暂时为空</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed">
                  今日聚焦从最新一期归档里选出，归档生成后会自动出现在这里。
                </p>
              </>
            ) : (
              <>
                <p>{periodName}由每天的归档累计而成，目前还没有可用的归档</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3 h-10 px-3 sm:h-8"
                  onClick={() => setPeriod("daily")}
                >
                  查看今日聚焦
                </Button>
              </>
            )
          ) : period === "daily" ? (
            <>
              <p>今日没有达到入选门槛的条目</p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed">{minScoreNote}。</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 h-10 px-3 sm:h-8"
                onClick={() => setPeriod("weekly")}
              >
                查看本周聚焦
              </Button>
            </>
          ) : (
            <>
              <p>
                近 <span className="num text-ink-secondary">{board.windowDays}</span> 天已有{" "}
                <span className="num text-ink-secondary">{days.length}</span>{" "}
                天归档，但没有条目达到入选门槛
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed">{minScoreNote}。</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 h-10 px-3 sm:h-8"
                onClick={() => setPeriod(period === "weekly" ? "daily" : "weekly")}
              >
                {period === "weekly" ? "查看今日聚焦" : "查看本周聚焦"}
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default FocusBoard;
