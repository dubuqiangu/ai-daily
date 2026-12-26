import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDownWideNarrow, EyeOff, Inbox, ListFilter, RotateCcw, Search, Timer, X } from "lucide-react";
import { ItemRow } from "@/components/feed/ItemRow";
import { Button } from "@/components/ui/button";
import { byPublishedDesc, byRankDesc, hasHeatData as hasHeatScores, sourceColor } from "@/lib/data";
import { markItemRead, showAllSources, useHiddenSources, useReadItems } from "@/lib/prefs";
import type { FeedItem, SourceInfo } from "@/lib/types";
import { withBase } from "@/lib/url";
import { cn } from "@/lib/utils";

type SortMode = "heat" | "latest";
type ReadFilter = "all" | "unread";

/** 大列表阈值：超过就走虚拟滚动（水合后再切，SSR 仍直出预览） */
const VIRTUALIZE_THRESHOLD = 120;
/** SSR / 水合前的直出条数：保证无 JS 时首屏也有内容与外链 */
const SSR_PREVIEW_COUNT = 24;

interface FeedListProps {
  items: FeedItem[];
  sources: SourceInfo[];
  /** 相对时间基准（generatedAt） */
  nowIso?: string;
  /** 是否允许对大数据量启用虚拟滚动 */
  virtualized?: boolean;
}

/** 组内完整列表：排序 / 未读筛选 / 搜索 / 信息源筛选联动，虚拟滚动支撑大数据量 */
export function FeedList({ items, sources, nowIso, virtualized = true }: FeedListProps) {
  const hasHeat = useMemo(() => hasHeatScores(items), [items]);
  const [sortMode, setSortMode] = useState<SortMode>(() => (hasHeat ? "heat" : "latest"));
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [query, setQuery] = useState("");
  const [mounted, setMounted] = useState(false);
  const hidden = useHiddenSources();
  const read = useReadItems();

  useEffect(() => {
    setMounted(true);
  }, []);

  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const result = items.filter((item) => {
      if (hidden.has(item.sourceId)) return false;
      if (readFilter === "unread" && read.has(item.id)) return false;
      if (keyword) {
        const haystack = `${item.title} ${item.summary ?? ""}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
    // 「热度优先」按契约 v2 排序（heatScore 优先，无分值的紧跟其后按时间倒序）；无任何分值或「最新优先」按时间倒序
    return [...result].sort(sortMode === "heat" && hasHeat ? byRankDesc : byPublishedDesc);
  }, [items, hidden, read, readFilter, query, sortMode, hasHeat]);

  const hiddenCount = useMemo(
    () => sources.filter((source) => hidden.has(source.id)).length,
    [sources, hidden],
  );

  // 整组 0 条（例如刚接入、还没抓到内容的分组）：不摆排序 / 筛选工具条，直接给空态与下一步
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
        <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
          <Inbox className="size-4" aria-hidden />
        </span>
        <p>这个分组还没有条目</p>
        <p className="mt-1 max-w-sm text-xs leading-relaxed">
          下一轮抓取完成后，这里会显示该分组的最新内容；也可以先回到聚焦首页看看其他分组。
        </p>
        <a
          href={withBase("/")}
          target="_blank"
          rel="noopener noreferrer"
          title="回到聚焦（新窗口）"
          className="mt-4 inline-flex h-10 items-center gap-1 rounded-lg border border-hairline bg-surface-1 px-3 text-xs text-foreground outline-none transition-colors hover:border-hairline-strong hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8"
        >
          回到聚焦
        </a>
      </div>
    );
  }

  /* 有筛选（搜索 / 只看未读 / 隐藏了来源）时给出「显示 N / 共 M 条」的实时反馈 */
  const keyword = query.trim();
  const hasActiveFilter = keyword.length > 0 || readFilter === "unread" || hiddenCount > 0;
  const filterDescriptions: string[] = [];
  if (keyword) filterDescriptions.push(`搜索「${keyword}」`);
  if (readFilter === "unread") filterDescriptions.push("只看未读");
  if (hiddenCount > 0) filterDescriptions.push(`已隐藏 ${hiddenCount} 个来源`);

  const clearSearchAndReadFilter = () => {
    setQuery("");
    setReadFilter("all");
  };

  const useVirtualList = virtualized && mounted && filtered.length > VIRTUALIZE_THRESHOLD;
  // 水合前（SSR）只直出前 24 条普通列表，水合后再按需切虚拟滚动
  const previewOnly = virtualized && !mounted && filtered.length > SSR_PREVIEW_COUNT;
  const plainItems = previewOnly ? filtered.slice(0, SSR_PREVIEW_COUNT) : filtered;

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {/* 工具条：排序 / 筛选 / 搜索 */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-surface-1/70 p-2">
        <Segmented
          ariaLabel="排序方式"
          options={[
            {
              value: "heat",
              label: "热度优先",
              icon: ArrowDownWideNarrow,
              disabled: !hasHeat,
              disabledReason: "本组来源暂未提供热度数据，无法按热度排序",
            },
            { value: "latest", label: "最新优先", icon: Timer, disabled: false },
          ]}
          value={sortMode}
          onChange={(value) => setSortMode(value as SortMode)}
        />
        <Segmented
          ariaLabel="阅读状态"
          options={[
            { value: "all", label: "全部", icon: ListFilter, disabled: false },
            { value: "unread", label: "未读", icon: EyeOff, disabled: false },
          ]}
          value={readFilter}
          onChange={(value) => setReadFilter(value as ReadFilter)}
        />
        <label className="relative ml-auto min-w-36 flex-1 sm:max-w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-tertiary" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题 / 摘要"
            aria-label="搜索标题或摘要"
            className="h-10 w-full rounded-lg border border-hairline-soft bg-background/60 ps-8 pe-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/40 sm:h-8"
          />
        </label>
      </div>

      {!hasHeat && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          本组来源暂未提供热度数据，「热度优先」不可用，已按发布时间从新到旧排列。
        </p>
      )}

      {hiddenCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-hairline-soft bg-surface-1/50 px-3 py-1.5 text-xs text-muted-foreground">
          已隐藏 {hiddenCount} 个来源的内容
          <Button variant="ghost" size="sm" className="ml-auto h-10 gap-1 px-2 text-xs sm:h-8" onClick={() => showAllSources()}>
            <RotateCcw className="size-3" aria-hidden />
            恢复全部
          </Button>
        </div>
      )}

      {hasActiveFilter && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <p role="status" aria-live="polite" className="flex flex-wrap items-center gap-x-1.5">
            <span>
              显示 <span className="num font-medium text-foreground">{filtered.length}</span> / 共{" "}
              <span className="num font-medium text-foreground">{items.length}</span> 条
            </span>
            {filterDescriptions.length > 0 && (
              <>
                <span aria-hidden className="text-hairline-tertiary">
                  ·
                </span>
                <span>{filterDescriptions.join(" · ")}</span>
              </>
            )}
          </p>
          {(keyword || readFilter === "unread") && (
            <Button
              variant="ghost"
              size="sm"
              className="h-10 gap-1 px-2 text-xs sm:h-8"
              onClick={clearSearchAndReadFilter}
            >
              <X className="size-3" aria-hidden />
              清空筛选
            </Button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <ListFilter className="size-4" aria-hidden />
          </span>
          <p>没有符合条件的条目</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {hiddenCount > 0
              ? "可以试试清空搜索、切换筛选，或恢复被隐藏的来源"
              : "可以试试清空搜索或切换筛选条件"}
          </p>
          {(keyword || readFilter === "unread" || hiddenCount > 0) && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {keyword && (
                <Button variant="secondary" size="sm" className="h-10 px-3 sm:h-8" onClick={() => setQuery("")}>
                  清空搜索
                </Button>
              )}
              {readFilter === "unread" && (
                <Button variant="secondary" size="sm" className="h-10 px-3 sm:h-8" onClick={() => setReadFilter("all")}>
                  查看全部条目
                </Button>
              )}
              {hiddenCount > 0 && (
                <Button variant="secondary" size="sm" className="h-10 px-3 sm:h-8" onClick={() => showAllSources()}>
                  恢复全部来源
                </Button>
              )}
            </div>
          )}
        </div>
      ) : useVirtualList ? (
        <VirtualList items={filtered} sourceMap={sourceMap} read={read} nowIso={nowIso} />
      ) : (
        <ol className="panel overflow-hidden">
          {plainItems.map((item) => (
            <ListRow key={item.id} item={item} sourceMap={sourceMap} read={read} nowIso={nowIso} />
          ))}
        </ol>
      )}
    </div>
  );
}

/* ---------- 列表行 ---------- */

function ListRow({
  item,
  sourceMap,
  read,
  nowIso,
}: {
  item: FeedItem;
  sourceMap: Map<string, SourceInfo>;
  read: ReadonlySet<string>;
  nowIso?: string;
}) {
  const source = sourceMap.get(item.sourceId);
  return (
    <li className="border-b border-hairline-soft last:border-b-0">
      <ItemRow
        item={item}
        sourceLabel={source?.label ?? item.sourceId}
        sourceColor={sourceColor(item.sourceId)}
        sourceSite={source?.site}
        read={read.has(item.id)}
        onOpen={markItemRead}
        nowIso={nowIso}
      />
    </li>
  );
}

function VirtualList({
  items,
  sourceMap,
  read,
  nowIso,
}: {
  items: FeedItem[];
  sourceMap: Map<string, SourceInfo>;
  read: ReadonlySet<string>;
  nowIso?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 86,
    overscan: 8,
  });

  return (
    <div
      ref={scrollRef}
      className="scroll-thin panel h-[calc(100dvh-360px)] min-h-72 overflow-y-auto lg:h-[calc(100dvh-300px)]"
    >
      {/* 不再用 prefsVersion 做 key 重挂载：已读/隐藏变化只更新行内容，保留虚拟列表 DOM 与滚动位置 */}
      <ol style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const item = items[virtualRow.index]!;
          const source = sourceMap.get(item.sourceId);
          return (
            <li
              key={item.id}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <ItemRow
                item={item}
                sourceLabel={source?.label ?? item.sourceId}
                sourceColor={sourceColor(item.sourceId)}
                sourceSite={source?.site}
                read={read.has(item.id)}
                onOpen={markItemRead}
                nowIso={nowIso}
              />
              <div className="mx-4 border-b border-hairline-soft" />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------- 小型分段选择器（radiogroup，支持左右方向键） ---------- */

interface SegmentedOption {
  value: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  /** 禁用原因：悬停提示 + 无障碍说明 */
  disabledReason?: string;
}

function Segmented({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabledOptions = options.filter((option) => !option.disabled);
  const activeOption = options.find((option) => option.value === value && !option.disabled);
  const focusableValue = (activeOption ?? enabledOptions[0])?.value;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentValue: string) => {
    if (enabledOptions.length === 0) return;
    const currentIndex = enabledOptions.findIndex((option) => option.value === currentValue);
    let nextOption: SegmentedOption | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextOption = enabledOptions[(currentIndex + 1) % enabledOptions.length];
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextOption = enabledOptions[(currentIndex - 1 + enabledOptions.length) % enabledOptions.length];
    } else if (event.key === "Home") {
      nextOption = enabledOptions[0];
    } else if (event.key === "End") {
      nextOption = enabledOptions[enabledOptions.length - 1];
    } else {
      return;
    }
    event.preventDefault();
    if (!nextOption) return;
    onChange(nextOption.value);
    const nextIndex = options.findIndex((option) => option.value === nextOption.value);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-lg border border-hairline-soft bg-surface-2/60 p-0.5">
      {options.map((option, index) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            title={option.disabled ? option.disabledReason : undefined}
            tabIndex={option.value === focusableValue ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, option.value)}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-md px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40 sm:h-8",
              active
                ? "bg-surface-3 font-medium text-foreground shadow-[inset_0_1px_0_var(--edge-highlight)] ring-1 ring-hairline-strong"
                : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Icon className="size-3" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
