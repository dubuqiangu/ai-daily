import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, RotateCcw, TriangleAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { GROUPS, sourceColor, sourceSite } from "@/lib/data";
import {
  OPEN_SOURCE_PANEL_EVENT,
  setSourceHidden,
  showAllSources,
  useHiddenSources,
  useSourcePanelOpen,
} from "@/lib/prefs";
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

const DEFAULT_SCOPE_HINT = "隐藏后立即过滤热门榜单与列表；分组卡片与每日摘要保持不变。";

/** 某来源的状态说明（悬停提示）：失败原因 / 沿用上轮 / 正常抓到 */
function sourceStatusTitle(source: SourceInfo): string {
  if (!source.ok) {
    const reason = source.error ? `：${source.error}` : "";
    return source.stale
      ? `这次没抓到新内容，沿用上一次的内容${reason}`
      : `这次抓取失败，没有该来源的内容${reason}`;
  }
  if (typeof source.fetchedCount === "number") {
    return `这次抓到 ${source.fetchedCount} 条，保留 ${source.itemCount} 条`;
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
        "inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-8",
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
 * 每个分组标题本身也是折叠按钮：可单独展开 / 收起，不影响其他分组与源开关状态。
 */
export function SourcePanel({ sources, scopeHint = DEFAULT_SCOPE_HINT, collapsible = true }: SourcePanelProps) {
  const hidden = useHiddenSources();
  const panelId = useId();
  const [open, setOpen] = useSourcePanelOpen();
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<GroupId>>(new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // 外部（如「抓取失败」提示里的按钮）请求打开并定位到本面板：只响应当前视口下可见的那个实例
  useEffect(() => {
    const handleOpenRequest = () => {
      const root = rootRef.current;
      if (!root) return;

      if (!collapsible) {
        const details = root.closest("details");
        if (!details || details.getClientRects().length === 0) return;
        details.open = true;
        scrollIntoViewRespectingMotion(details);
        details.querySelector("summary")?.focus({ preventScroll: true });
        return;
      }

      if (root.getClientRects().length === 0) return;
      setOpen(true);
      scrollIntoViewRespectingMotion(root);
      toggleRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener(OPEN_SOURCE_PANEL_EVENT, handleOpenRequest);
    return () => window.removeEventListener(OPEN_SOURCE_PANEL_EVENT, handleOpenRequest);
  }, [collapsible, setOpen]);

  const hiddenInPanel = sources.filter((source) => hidden.has(source.id)).length;
  const summaryText =
    hiddenInPanel > 0 ? `${sources.length} 个源 · 已隐藏 ${hiddenInPanel}` : `${sources.length} 个源 · 全部显示`;

  const toggleGroup = (groupId: GroupId) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const byGroup = new Map<GroupId, SourceInfo[]>();
  for (const source of sources) {
    const list = byGroup.get(source.group) ?? [];
    list.push(source);
    byGroup.set(source.group, list);
  }

  const sourceGroups = (
    <div className="space-y-2.5">
      {GROUPS.map((group) => {
        const groupSources = byGroup.get(group.id);
        if (!groupSources?.length) return null;
        const groupCollapsed = collapsedGroups.has(group.id);
        const listId = `${panelId}-group-${group.id}`;
        return (
          <div key={group.id}>
            <button
              type="button"
              aria-expanded={!groupCollapsed}
              aria-controls={listId}
              onClick={() => toggleGroup(group.id)}
              className="group/group -mx-1 flex min-h-10 w-full items-center gap-1.5 rounded-md px-1 py-1.5 text-left outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-8"
            >
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-3 shrink-0 text-muted-foreground transition-transform duration-200",
                  groupCollapsed && "-rotate-90",
                )}
              />
              <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: group.accent }} />
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover/group:text-foreground">
                {group.label}
              </span>
              <span className="num ml-auto shrink-0 text-[11px] text-muted-foreground">
                {groupSources.length} 个源
              </span>
            </button>
            <ul id={listId} hidden={groupCollapsed} className="mt-0.5 space-y-0.5">
              {groupSources.map((source) => {
                const shown = !hidden.has(source.id);
                const failedWithoutFallback = !source.ok && !source.stale;
                const site = sourceSite(source.id);
                const labelClassName = cn(
                  "min-w-0 flex-1 truncate text-[13px]",
                  (!source.ok || !shown) && "text-muted-foreground",
                  failedWithoutFallback && "line-through decoration-border",
                );
                return (
                  <li
                    key={source.id}
                    className="flex min-h-10 items-center gap-2 rounded-md px-1.5 py-0 hover:bg-surface-2 sm:min-h-8 sm:py-1"
                    title={sourceStatusTitle(source)}
                  >
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: source.ok && shown ? sourceColor(source.id) : "var(--hairline-tertiary)" }}
                    />
                    {site ? (
                      <a
                        href={site}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`打开 ${source.label} 官网（新窗口）`}
                        className={cn(
                          labelClassName,
                          "group/link inline-flex items-center gap-1 self-stretch rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                        )}
                      >
                        <span className="truncate">{source.label}</span>
                        <ArrowUpRight
                          aria-hidden
                          className="size-3 shrink-0 text-muted-foreground transition-colors group-hover/link:text-heat"
                        />
                      </a>
                    ) : (
                      <span className={labelClassName}>{source.label}</span>
                    )}
                    {source.stale && (
                      <span
                        className="shrink-0 rounded-xs bg-warning/15 px-1 py-px text-[10px] leading-4 text-warning"
                        aria-label="这次没抓到，沿用上一次的内容"
                      >
                        沿用
                      </span>
                    )}
                    {!source.ok && (
                      <TriangleAlert
                        className="size-3 shrink-0 text-warning"
                        aria-label={source.stale ? "抓取失败，沿用上一次的内容" : "抓取失败"}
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
      <div ref={rootRef} className="text-sm">
        {hiddenInPanel > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="num text-[11px] text-muted-foreground">已隐藏 {hiddenInPanel} 个源</span>
            <RestoreAllButton className="-me-1.5" />
          </div>
        )}
        <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">{scopeHint}</p>
        {sourceGroups}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
            className="group -mx-1 flex w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-xs font-medium tracking-[0.4px] text-muted-foreground uppercase transition-colors group-hover:text-foreground">
                {SOURCE_PANEL_TITLE}
              </span>
              <span className="num text-xs leading-4 font-normal text-muted-foreground">{summaryText}</span>
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:text-foreground",
                open && "rotate-180",
              )}
            />
          </button>
        </div>
        {hiddenInPanel > 0 && <RestoreAllButton className="-me-1 mt-0.5" />}
      </div>

      <div id={panelId} hidden={!open} className="mt-2.5">
        <p className="mb-2.5 text-xs leading-relaxed text-muted-foreground">{scopeHint}</p>
        {sourceGroups}
      </div>
    </div>
  );
}

function scrollIntoViewRespectingMotion(element: Element) {
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  element.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
}
