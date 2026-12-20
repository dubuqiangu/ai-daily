import { useMemo } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { sourceSite } from "@/lib/data";
import { isSafeExternalUrl } from "@/lib/url";
import type { SourceInfo } from "@/lib/types";

interface HeatChartProps {
  sources: SourceInfo[];
  /** 只取条目数最多的前 N 个来源（紧凑版右栏图表用） */
  limit?: number;
  /** 图表标题 */
  title?: string;
}

interface ChartDatum {
  id: string;
  /** Y 轴展示文案（长标签已按宽度截断，失败/沿用附在末尾） */
  displayName: string;
  /** tooltip 里的完整来源名 */
  label: string;
  /** 来源官网地址（已用 isSafeExternalUrl 守卫）；没有时为 null，渲染成纯文本 */
  site: string | null;
  count: number;
  failed: boolean;
  stale: boolean;
}

interface AxisTickProps {
  x?: number;
  y?: number;
  width?: number;
  index?: number;
  textAnchor?: "start" | "middle" | "end";
  payload?: unknown;
  className?: string;
}

/** 按 11px 字号估算文本宽度：CJK 约 11px，其余约 6.2px */
function estimateTextWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    width += char.codePointAt(0)! >= 0x2e80 ? 11 : 6.2;
  }
  return width;
}

function truncateToWidth(text: string, maxWidth: number): string {
  if (estimateTextWidth(text) <= maxWidth) return text;
  let result = "";
  let width = 0;
  const ellipsisWidth = 11;
  for (const char of text) {
    const charWidth = char.codePointAt(0)! >= 0x2e80 ? 11 : 6.2;
    if (width + charWidth + ellipsisWidth > maxWidth) break;
    result += char;
    width += charWidth;
  }
  return `${result}…`;
}

const AXIS_LABEL_WIDTH = 104;
const AXIS_TEXT_BUDGET = 92;

function buildDisplayName(source: SourceInfo): string {
  if (source.ok) return truncateToWidth(source.label, AXIS_TEXT_BUDGET);
  const tag = source.stale ? "沿用" : "失败";
  const tagWidth = estimateTextWidth(tag) + 4;
  return `${truncateToWidth(source.label, AXIS_TEXT_BUDGET - tagWidth)} ${tag}`;
}

/** 条形颜色：正常来源用唯一强调色；沿用（失败但有旧数据）用 warning；抓取失败用中性灰 */
function barColor(datum: ChartDatum): string {
  if (!datum.failed) return "var(--accent)";
  return datum.stale ? "var(--warning)" : "var(--muted-foreground)";
}

/** 榜单数据：各来源本轮条目数（统一用最终 itemCount）；失败来源灰条并标「失败」，沿用上轮的标「沿用」 */
export function HeatChart({ sources, limit, title = "各来源条目数" }: HeatChartProps) {
  const data = useMemo<ChartDatum[]>(
    () =>
      [...sources]
        .sort((a, b) => b.itemCount - a.itemCount)
        .slice(0, limit ?? sources.length)
        .map((source) => {
          const site = source.site?.trim();
          return {
            id: source.id,
            displayName: buildDisplayName(source),
            label: source.label,
            site: site && isSafeExternalUrl(site) ? site : null,
            count: source.itemCount,
            failed: !source.ok,
            stale: Boolean(source.stale),
          };
        }),
    [sources, limit],
  );

  /** Y 轴刻度：来源名可点，直接在新窗口打开官网；没有官网地址时退回纯文本 */
  const renderAxisTick = (tickProps: AxisTickProps) => {
    const { x = 0, y = 0, index, textAnchor = "end" } = tickProps;
    const datum = typeof index === "number" ? data[index] : undefined;
    const fallbackText = typeof tickProps.payload === "string" ? tickProps.payload : "";
    const textProps = {
      x: x - 6,
      y,
      dy: "0.34em",
      textAnchor,
      fontSize: 11,
      className: "fill-muted-foreground",
    };
    if (!datum) {
      return (
        <text key="tick" {...textProps}>
          {fallbackText}
        </text>
      );
    }
    if (!datum.site) {
      return (
        <text key={datum.id} {...textProps}>
          {datum.displayName}
        </text>
      );
    }
    return (
      <a
        key={datum.id}
        href={datum.site}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`打开 ${datum.label} 官网（新窗口）`}
        className="cursor-pointer outline-none hover:[&>text]:fill-foreground focus-visible:[&>text]:fill-foreground"
      >
        <title>{`打开 ${datum.label} 官网（新窗口）`}</title>
        <text {...textProps}>{datum.displayName}</text>
      </a>
    );
  };

  return (
    <section aria-label="各来源条目数统计">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 className="text-xs font-medium tracking-[0.4px] text-muted-foreground uppercase">{title}</h2>
        <span className="text-xs text-muted-foreground">点来源名打开官网</span>
      </div>
      <div className="rounded-lg border border-hairline bg-surface-1 p-3">
        <div style={{ height: data.length * 26 + 16 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="displayName"
                width={AXIS_LABEL_WIDTH}
                interval={0}
                tickLine={false}
                axisLine={false}
                tick={renderAxisTick as never}
              />
              <Tooltip
                cursor={{ fill: "var(--surface-2)" }}
                content={(tooltipProps) => {
                  if (!tooltipProps.active) return null;
                  const datum = tooltipProps.payload?.[0]?.payload as ChartDatum | undefined;
                  if (!datum) return null;
                  const valueText = datum.failed
                    ? datum.stale
                      ? `这次没抓到新内容，沿用上一次的 ${datum.count} 条`
                      : "这次抓取失败"
                    : `${datum.count} 条`;
                  return (
                    <div className="rounded-lg border border-hairline-strong bg-popover px-2.5 py-1.5 text-xs text-foreground">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span
                          aria-hidden
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: barColor(datum) }}
                        />
                        {datum.site ? (
                          <a
                            href={datum.site}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`打开 ${datum.label} 官网（新窗口）`}
                            className="rounded-sm text-heat outline-none transition-colors hover:text-accent-hover focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            {datum.label} ↗
                          </a>
                        ) : (
                          <span>{datum.label}</span>
                        )}
                      </div>
                      <div className="mt-0.5 text-muted-foreground">{valueText}</div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="count" radius={[0, 3, 3, 0]} barSize={10} background={{ fill: "var(--surface-2)" }}>
                {data.map((entry) => (
                  <Cell key={entry.id} fill={barColor(entry)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
