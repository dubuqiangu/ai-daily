import { RotateCcw, TriangleAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { GROUPS, sourceColor } from "@/lib/data";
import { setSourceHidden, showAllSources, useHiddenSources } from "@/lib/prefs";
import type { GroupId, SourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SourcePanelProps {
  sources: SourceInfo[];
  /** 作用范围说明：源开关只联动 React 实时列表，不改变静态卡片 */
  scopeHint?: string;
}

const DEFAULT_SCOPE_HINT = "隐藏后立即过滤实时榜单与分组列表；分组卡片与每日摘要为静态快照。";

/** 某源的状态说明（悬停提示）：失败原因 / 沿用上轮 / 正常产出 */
function sourceStatusTitle(source: SourceInfo): string {
  if (!source.ok) {
    const reason = source.error ? `：${source.error}` : "";
    return source.stale
      ? `本轮抓取失败，沿用上一轮内容${reason}`
      : `本轮抓取失败，没有该源内容${reason}`;
  }
  if (typeof source.fetchedCount === "number") {
    return `本轮抓到 ${source.fetchedCount} 条，保留 ${source.itemCount} 条`;
  }
  return `${source.label} · 保留 ${source.itemCount} 条`;
}

/** 源开关面板：按组分区、持久化隐藏、抓取失败 / 沿用上轮的源给出状态提示 */
export function SourcePanel({ sources, scopeHint = DEFAULT_SCOPE_HINT }: SourcePanelProps) {
  const hidden = useHiddenSources();

  const byGroup = new Map<GroupId, SourceInfo[]>();
  for (const source of sources) {
    const list = byGroup.get(source.group) ?? [];
    list.push(source);
    byGroup.set(source.group, list);
  }

  return (
    <div className="text-sm">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">源开关</h2>
        {hidden.size > 0 && (
          <button
            type="button"
            onClick={() => showAllSources()}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-3" />
            恢复全部
          </button>
        )}
      </div>
      <p className="mb-2.5 text-[11px] leading-relaxed text-muted-foreground/80">{scopeHint}</p>

      <div className="space-y-3">
        {GROUPS.map((group) => {
          const groupSources = byGroup.get(group.id);
          if (!groupSources?.length) return null;
          return (
            <div key={group.id}>
              <div className="mb-1 flex items-center gap-1.5">
                <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: group.accent }} />
                <span className="text-xs font-medium text-muted-foreground">{group.label}</span>
              </div>
              <ul className="space-y-0.5">
                {groupSources.map((source) => {
                  const shown = !hidden.has(source.id);
                  const failedWithoutFallback = !source.ok && !source.stale;
                  return (
                    <li
                      key={source.id}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted/60"
                      title={sourceStatusTitle(source)}
                    >
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: source.ok && shown ? sourceColor(source.id) : "var(--border)" }}
                      />
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-[13px]",
                          (!source.ok || !shown) && "text-muted-foreground",
                          failedWithoutFallback && "line-through decoration-border",
                        )}
                      >
                        {source.label}
                      </span>
                      {source.stale && (
                        <span
                          className="shrink-0 rounded bg-amber-500/15 px-1 py-px text-[10px] leading-4 text-amber-500"
                          aria-label="本轮抓取失败，沿用上一轮内容"
                        >
                          沿用
                        </span>
                      )}
                      {!source.ok && (
                        <TriangleAlert
                          className="size-3 shrink-0 text-amber-500/80"
                          aria-label={source.stale ? "抓取失败，沿用上轮" : "抓取失败"}
                        />
                      )}
                      <span className="num shrink-0 text-[11px] text-muted-foreground">{source.itemCount}</span>
                      <Switch
                        checked={shown}
                        onCheckedChange={(checked) => setSourceHidden(source.id, !checked)}
                        aria-label={`显示或隐藏 ${source.label}`}
                        className="shrink-0"
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
