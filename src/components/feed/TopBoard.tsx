import { useMemo, useState } from "react";
import { EyeOff, Flame, Info } from "lucide-react";
import { ItemRow } from "@/components/feed/ItemRow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { byRankDesc, hasHeatData, sourceColor } from "@/lib/data";
import { markItemRead, showAllSources, useHiddenSources, useReadItems } from "@/lib/prefs";
import type { FeedItem, GroupId, SourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

const BOARD_SIZE = 10;

const GROUP_CHIPS: { id: "all" | GroupId; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "github", label: "GitHub" },
  { id: "ai-news", label: "新闻" },
  { id: "papers", label: "论文" },
  { id: "newsletter", label: "Newsletter" },
  { id: "cn", label: "中文" },
];

interface TopBoardProps {
  items: FeedItem[];
  sources: SourceInfo[];
  /** 相对时间基准（generatedAt） */
  nowIso?: string;
}

/**
 * 跨源热度总榜：组筛选 + 源开关联动 + 源内名次分热度条。
 * 排序严格按契约 v2：heatScore 降序 → publishedAt 降序 → id；
 * 条宽只取 heatScore（0-100，null → 0），不再跨源比较原始 heat。
 */
export function TopBoard({ items, sources, nowIso }: TopBoardProps) {
  const [activeGroup, setActiveGroup] = useState<"all" | GroupId>("all");
  const hidden = useHiddenSources();
  const read = useReadItems();

  const sourceMap = useMemo(
    () => new Map(sources.map((source) => [source.id, source])),
    [sources],
  );

  const scoped = useMemo(
    () =>
      items.filter(
        (item) => !hidden.has(item.sourceId) && (activeGroup === "all" || item.group === activeGroup),
      ),
    [items, hidden, activeGroup],
  );

  const scopeHasHeat = hasHeatData(scoped);
  // byRankDesc 在无 heatScore 时自动退化为按 publishedAt，任何组都有内容
  const ranked = useMemo(() => [...scoped].sort(byRankDesc).slice(0, BOARD_SIZE), [scoped]);

  return (
    <section aria-label="跨源热度榜">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-wide">
          <Flame className="size-4 text-heat" />
          跨源热度 Top {BOARD_SIZE}
          {!scopeHasHeat && (
            <Badge variant="secondary" className="ml-1 font-normal">
              按最新
            </Badge>
          )}
        </h2>
        <nav className="ml-auto flex flex-wrap gap-1" aria-label="按组筛选榜单">
          {GROUP_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-pressed={activeGroup === chip.id}
              onClick={() => setActiveGroup(chip.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs transition-colors",
                activeGroup === chip.id
                  ? "bg-primary font-medium text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {chip.label}
            </button>
          ))}
        </nav>
      </div>

      {/* 热度语义说明：可展开的一行小字，解答「热度条怎么算」 */}
      <details className="group mb-3 text-[11px] leading-relaxed text-muted-foreground/80">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 select-none hover:text-muted-foreground">
          <Info className="size-3 shrink-0" aria-hidden />
          热度条怎么算？
          <span aria-hidden className="transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <p className="mt-1 max-w-2xl ps-[18px]">
          热度条 = 源内名次分：各源第 1 名同为 100，第 2 名 90…；右侧徽章是各源原始指标（stars / points / 点击等），各源量纲不同，不能直接比较。
        </p>
      </details>

      {ranked.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          <p className="inline-flex items-center gap-2">
            <EyeOff className="size-4" />
            该范围下暂无条目，可能全部被隐藏了
          </p>
          {hidden.size > 0 && (
            <div>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => showAllSources()}>
                恢复全部源
              </Button>
            </div>
          )}
        </div>
      ) : (
        <ol className="overflow-hidden rounded-xl border bg-card/60">
          {ranked.map((item, index) => {
            const source = sourceMap.get(item.sourceId);
            const score = heatScoreValue(item);
            return (
              <li key={item.id} className="relative border-b last:border-b-0">
                <div className="relative">
                  <ItemRow
                    item={item}
                    sourceLabel={source?.label ?? item.sourceId}
                    sourceColor={sourceColor(item.sourceId)}
                    rank={index + 1}
                    read={read.has(item.id)}
                    onOpen={markItemRead}
                    nowIso={nowIso}
                  />
                  {/* 热度条：宽度直接取 heatScore（0-100），无分值不画条 */}
                  {score > 0 && (
                    <span
                      aria-hidden
                      className="absolute bottom-0 left-0 h-0.5 bg-gradient-to-r from-heat/70 to-heat/10"
                      style={{ width: `${score}%` }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** heatScore 夹到 0-100；null / 缺失 → 0（不画条） */
function heatScoreValue(item: FeedItem): number {
  if (typeof item.heatScore !== "number") return 0;
  return Math.min(Math.max(item.heatScore, 0), 100);
}
