import { useMemo, useState, type CSSProperties } from "react";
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
 * 全站热门总榜：组筛选 + 信息源筛选联动 + 按各来源内热度排名计分的热度条。
 * 排序严格按契约 v2：heatScore 降序 → publishedAt 降序 → id；
 * 条宽只取 heatScore（0-100，null → 0），不跨来源比较原始 heat。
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
    <section
      aria-label="全站热门榜"
      className="reveal"
      style={{ "--reveal-delay": "160ms" } as CSSProperties}
    >
      <div className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-2.5">
        <div className="min-w-0">
          <p className="kicker flex items-center gap-2 text-[10px]">
            <span aria-hidden className="h-px w-4 bg-primary" />
            Ranking · 全站热度
          </p>
          <h2 className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[20px] font-semibold sm:text-[22px]">
            <Flame className="size-[18px] text-heat" aria-hidden />
            全站热门 Top {BOARD_SIZE}
            <Badge variant="heat" className="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-primary/20 ring-inset">
              按热度
            </Badge>
            {!scopeHasHeat && (
              <Badge variant="secondary" className="px-2 py-0.5 text-[11px] font-normal">
                按最新
              </Badge>
            )}
          </h2>
        </div>
        <nav
          className="flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-hairline bg-surface-1/70 p-0.5 sm:ml-auto"
          aria-label="按分组筛选榜单"
        >
          {GROUP_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-pressed={activeGroup === chip.id}
              onClick={() => setActiveGroup(chip.id)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center rounded-full px-3 text-xs whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8",
                activeGroup === chip.id
                  ? "bg-surface-3 font-medium text-foreground shadow-[inset_0_1px_0_var(--edge-highlight)] ring-1 ring-hairline-strong"
                  : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              {chip.label}
            </button>
          ))}
        </nav>
      </div>

      {/* 热度说明：始终可见的一行，避免误读为「跨来源直接比原始热度」 */}
      <p className="mb-3 flex items-start gap-2 rounded-lg border border-hairline-soft bg-surface-1/50 px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0 text-heat" aria-hidden />
        <span>
          每条内容先在自己来源内按热度排名计分（第 1 名 100 分、第 2 名 90 分…），再按分数从高到低排；右侧徽章是各来源自己的原始热度（stars / points /
          点击等），不同来源的数字不能直接比较；累计型数字（如总点击、被引次数）不参与计分。
        </span>
      </p>

      {ranked.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <EyeOff className="size-4" aria-hidden />
          </span>
          <p className="inline-flex items-center gap-2">
            {hidden.size > 0 ? "这个范围下没有内容，可能是来源被隐藏了" : "这个分组暂时没有内容"}
          </p>
          {hidden.size > 0 && (
            <Button variant="secondary" size="sm" className="mt-3 h-10 px-3 sm:h-8" onClick={() => showAllSources()}>
              恢复全部
            </Button>
          )}
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="hidden grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-hairline-soft px-4 py-2 sm:grid">
            <span className="kicker text-right text-[10px]" aria-hidden>
              #
            </span>
            <span className="kicker text-[10px]">内容</span>
            <span className="kicker text-[10px]">热度</span>
          </div>
          <ol>
            {ranked.map((item, index) => {
              const source = sourceMap.get(item.sourceId);
              const score = heatScoreValue(item);
              return (
                <li key={item.id} className="relative border-b border-hairline-soft last:border-b-0">
                  <div className="relative">
                    <ItemRow
                      item={item}
                      sourceLabel={source?.label ?? item.sourceId}
                      sourceColor={sourceColor(item.sourceId)}
                      sourceSite={source?.site}
                      rank={index + 1}
                      read={read.has(item.id)}
                      onOpen={markItemRead}
                      nowIso={nowIso}
                    />
                    {/* 热度条：宽度直接取 heatScore（0-100），无分值不画条；离开行分隔线一点，不抢发丝线 */}
                    {score > 0 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-x-4 bottom-1.5 h-[2px] overflow-hidden rounded-full"
                      >
                        <span
                          className="bar-grow block h-full rounded-full bg-primary/60"
                          style={{
                            width: `${score}%`,
                            "--reveal-delay": `${140 + index * 40}ms`,
                          } as CSSProperties}
                        />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** heatScore 夹到 0-100；null / 缺失 → 0（不画条） */
function heatScoreValue(item: FeedItem): number {
  if (typeof item.heatScore !== "number") return 0;
  return Math.min(Math.max(item.heatScore, 0), 100);
}
