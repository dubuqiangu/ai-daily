import type { CSSProperties } from "react";
import { isSafeExternalUrl } from "@/lib/url";
import type { SourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

interface HeatChartProps {
  sources: SourceInfo[];
  /** 只取条目数最多的前 N 个来源（紧凑版右栏图表用） */
  limit?: number;
  /** 图表标题 */
  title?: string;
}

interface ChartDatum {
  id: string;
  label: string;
  /** 来源官网地址（已用 isSafeExternalUrl 守卫）；没有时为 null，渲染成纯文本 */
  site: string | null;
  count: number;
  failed: boolean;
  stale: boolean;
}

function describeValue(datum: ChartDatum): string {
  if (!datum.failed) return `${datum.label}：${datum.count} 条`;
  return datum.stale
    ? `${datum.label}：这次没抓到新内容，沿用上一次的 ${datum.count} 条`
    : `${datum.label}：这次抓取失败`;
}

/** 条形颜色：正常来源用唯一强调色；沿用（失败但有旧数据）用 warning；抓取失败用中性灰 */
function barClass(datum: ChartDatum): string {
  if (!datum.failed) return "bg-primary";
  return datum.stale ? "bg-warning/75" : "bg-muted-foreground/40";
}

/**
 * 各来源条目数：自写 CSS 条形图（不依赖 recharts，服务端直出、零客户端 JS）。
 * 失败来源灰条并标「失败」，沿用上轮的标「沿用」；点来源名可打开官网。
 */
export function HeatChart({ sources, limit, title = "各来源条目数" }: HeatChartProps) {
  const data: ChartDatum[] = [...sources]
    .sort((a, b) => b.itemCount - a.itemCount)
    .slice(0, limit ?? sources.length)
    .map((source) => {
      const site = source.site?.trim();
      return {
        id: source.id,
        label: source.label,
        site: site && isSafeExternalUrl(site) ? site : null,
        count: source.itemCount,
        failed: !source.ok,
        stale: Boolean(source.stale),
      };
    });
  const maxCount = Math.max(1, ...data.map((datum) => datum.count));

  return (
    <section aria-label="各来源条目数统计">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 className="kicker">{title}</h2>
        <span className="text-[11px] text-muted-foreground">点来源名打开官网</span>
      </div>
      <div className="panel p-3">
        <ul className="space-y-2">
          {data.map((datum, index) => {
            const width = datum.count > 0 ? Math.max(5, Math.round((datum.count / maxCount) * 100)) : 0;
            return (
              <li key={datum.id} title={describeValue(datum)}>
                <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-4">
                  {datum.site ? (
                    <a
                      href={datum.site}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`打开 ${datum.label} 官网（新窗口）`}
                      className="min-w-0 truncate rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      {datum.label}
                      <span aria-hidden className="ms-0.5 text-[10px] opacity-50">
                        ↗
                      </span>
                    </a>
                  ) : (
                    <span className="min-w-0 truncate text-muted-foreground">{datum.label}</span>
                  )}
                  <span className="num flex shrink-0 items-baseline gap-1 text-[11px] text-ink-secondary">
                    {datum.failed && (
                      <span
                        className={cn(
                          "text-[10px]",
                          datum.stale ? "text-warning" : "text-muted-foreground",
                        )}
                      >
                        {datum.stale ? "沿用" : "失败"}
                      </span>
                    )}
                    <span className="font-medium text-foreground">{datum.count}</span>
                  </span>
                </div>
                <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
                  {width > 0 && (
                    <div
                      className={cn("bar-grow h-full rounded-full", barClass(datum))}
                      style={{ width: `${width}%`, "--reveal-delay": `${index * 40}ms` } as CSSProperties}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
