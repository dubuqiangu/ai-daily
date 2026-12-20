import { useMemo } from "react";
import { ItemRow } from "@/components/feed/ItemRow";
import { Button } from "@/components/ui/button";
import { sourceColor } from "@/lib/data";
import { markItemRead } from "@/lib/prefs";
import type { SearchEntry } from "@/lib/search";
import type { SourceInfo } from "@/lib/types";

interface SearchResultsProps {
  entries: SearchEntry[];
  sources: SourceInfo[];
  read: ReadonlySet<string>;
  nowIso?: string;
  /** 最多渲染多少行；缺省为全部 */
  visibleCount?: number;
  /** 有更多结果可显示时提供，点按钮追加一页 */
  onShowMore?: () => void;
}

/**
 * 搜索结果列表：复用 ItemRow（与全站一致的来源、时间、热度、已读样式）。
 * 不隐藏计数口径：计数由父组件按全部命中数显示，这里只负责分页渲染。
 */
export function SearchResults({ entries, sources, read, nowIso, visibleCount, onShowMore }: SearchResultsProps) {
  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);
  const visibleEntries = visibleCount === undefined ? entries : entries.slice(0, visibleCount);
  const remainingCount = entries.length - visibleEntries.length;

  return (
    <div className="flex flex-col gap-3">
      <ol className="overflow-hidden rounded-lg border border-hairline bg-surface-1">
        {visibleEntries.map((entry) => {
          const source = sourceMap.get(entry.sourceId);
          return (
            <li key={entry.id} className="border-b border-hairline last:border-b-0">
              <ItemRow
                item={entry}
                sourceLabel={source?.label ?? entry.sourceLabel}
                sourceColor={sourceColor(entry.sourceId)}
                sourceSite={source?.site ?? null}
                read={read.has(entry.id)}
                onOpen={markItemRead}
                nowIso={nowIso}
              />
            </li>
          );
        })}
      </ol>
      {remainingCount > 0 && onShowMore && (
        <div className="text-center">
          <Button variant="secondary" size="sm" className="h-10 px-3 text-xs sm:h-8" onClick={onShowMore}>
            显示更多（还有 {remainingCount} 条）
          </Button>
        </div>
      )}
    </div>
  );
}
