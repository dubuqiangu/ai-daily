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
import { sourceColor } from "@/lib/data";
import type { SourceInfo } from "@/lib/types";

interface HeatChartProps {
  sources: SourceInfo[];
  /** 只取条目数最多的前 N 个源（紧凑版右栏图表用） */
  limit?: number;
  /** 图表标题 */
  title?: string;
}

interface ChartDatum {
  id: string;
  /** Y 轴展示文案（长标签已按宽度截断，失败/沿用附在末尾） */
  displayName: string;
  /** tooltip 里的完整源名 */
  label: string;
  count: number;
  failed: boolean;
  stale: boolean;
  color: string;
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
const AXIS_TEXT_BUDGET = 98;

function buildDisplayName(source: SourceInfo): string {
  if (source.ok) return truncateToWidth(source.label, AXIS_TEXT_BUDGET);
  const tag = source.stale ? "沿用" : "失败";
  const tagWidth = estimateTextWidth(tag) + 4;
  return `${truncateToWidth(source.label, AXIS_TEXT_BUDGET - tagWidth)} ${tag}`;
}

/** 各源本轮产出条目数（统一用最终 itemCount）：健康度一览；失败源灰条并标「失败」，沿用上轮的标「沿用」 */
export function HeatChart({ sources, limit, title = "源产出 · 条目数" }: HeatChartProps) {
  const data = useMemo<ChartDatum[]>(
    () =>
      [...sources]
        .sort((a, b) => b.itemCount - a.itemCount)
        .slice(0, limit ?? sources.length)
        .map((source) => ({
          id: source.id,
          displayName: buildDisplayName(source),
          label: source.label,
          count: source.itemCount,
          failed: !source.ok,
          stale: Boolean(source.stale),
          color: sourceColor(source.id),
        })),
    [sources, limit],
  );

  return (
    <section aria-label="各源产出统计">
      <h2 className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        {title}
      </h2>
      <div className="rounded-xl border bg-card/60 p-3">
        <div style={{ height: data.length * 26 + 16 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="displayName"
                width={AXIS_LABEL_WIDTH}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                  color: "var(--foreground)",
                }}
                formatter={(value: number | string, _name, entry) => {
                  const datum = entry?.payload as ChartDatum | undefined;
                  if (!datum) return [`${value}`, undefined];
                  if (datum.failed) {
                    return [
                      datum.stale ? `本轮抓取失败，沿用上轮 ${datum.count} 条` : "抓取失败",
                      datum.label,
                    ];
                  }
                  return [`${value} 条`, datum.label];
                }}
              />
              <Bar dataKey="count" radius={[0, 3, 3, 0]} barSize={10} background={{ fill: "var(--muted)", opacity: 0.35 }}>
                {data.map((entry) => (
                  <Cell key={entry.id} fill={entry.failed ? "var(--border)" : entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
