import { useId } from "react";
import { ChevronDown, RotateCcw, TriangleAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { GROUPS, sourceColor } from "@/lib/data";
import { setSourceHidden, showAllSources, useHiddenSources, useSourcePanelOpen } from "@/lib/prefs";
import type { GroupId, SourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SourcePanelProps {
  sources: SourceInfo[];
  /** 作用范围说明：信息源筛选只联动 React 实时列表，不改变静态卡片 */
  scopeHint?: string;
  /**
   * 是否自带展开 / 收起开关（默认 true，用于桌面侧栏）。
   * 移动端套在 <details> 里时传 false，由外层 <details> 负责折叠，避免两层折叠叠在一起。
   */
  collapsible?: boolean;
}

/** 全站统一的面板名称：桌面侧栏、移动端 <details> 标题共用同一份文案 */
export const SOURCE_PANEL_TITLE = "信息源筛选";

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

/** 恢复全部：清空本机保存的隐藏源（收起态快捷操作与展开面板共用同一个按钮） */
function RestoreAllButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => showAllSources()}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
    >
      <RotateCcw className="size-3" aria-hidden />
      恢复全部
    </button>
  );
}

/**
 * 信息源筛选面板：按组分区、持久化隐藏、抓取失败 / 沿用上轮的源给出状态提示。
 * 桌面侧栏默认收起（标题 + 「N 个源 · 已隐藏 M」摘要 + 箭头），展开后显示作用范围与源列表；
 * 移动端放在 <details> 内（collapsible=false），由 <details> 承担折叠。
 */
export function SourcePanel({ sources, scopeHint = DEFAULT_SCOPE_HINT, collapsible = true }: SourcePanelProps) {
  const hidden = useHiddenSources();
  const panelId = useId();
  const [open, setOpen] = useSourcePanelOpen();

  const hiddenInPanel = sources.filter((source) => hidden.has(source.id)).length;
  const summaryText =
    hiddenInPanel > 0 ? `${sources.length} 个源 · 已隐藏 ${hiddenInPanel}` : `${sources.length} 个源 · 全部显示`;

  const byGroup = new Map<GroupId, SourceInfo[]>();
  for (const source of sources) {
    const list = byGroup.get(source.group) ?? [];
    list.push(source);
    byGroup.set(source.group, list);
  }

  const sourceGroups = (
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
  );

  // 移动端 <details> 内：标题与折叠箭头已在外层 summary 上，这里不重复
  if (!collapsible) {
    return (
      <div className="text-sm">
        {hiddenInPanel > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="num text-[11px] text-muted-foreground">已隐藏 {hiddenInPanel} 个源</span>
            <RestoreAllButton className="-me-1.5" />
          </div>
        )}
        <p className="mb-2.5 text-[11px] leading-relaxed text-muted-foreground/80">{scopeHint}</p>
        {sourceGroups}
      </div>
    );
  }

  return (
    <div className="text-sm">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
            className="group -mx-1 flex w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase transition-colors group-hover:text-foreground">
                {SOURCE_PANEL_TITLE}
              </span>
              <span className="num text-[11px] leading-4 font-normal text-muted-foreground/80">{summaryText}</span>
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:text-foreground",
                open && "rotate-180",
              )}
            />
          </button>
        </h2>
        {hiddenInPanel > 0 && <RestoreAllButton className="-me-1 mt-0.5" />}
      </div>

      <div id={panelId} hidden={!open} className="mt-2.5">
        <p className="mb-2.5 text-[11px] leading-relaxed text-muted-foreground/80">{scopeHint}</p>
        {sourceGroups}
      </div>
    </div>
  );
}
