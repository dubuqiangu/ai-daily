import { useMemo, useState, type CSSProperties } from "react";
import { CalendarRange, EyeOff, Flame, Info } from "lucide-react";
import { BoardPeriodSwitch, type BoardPeriod } from "@/components/feed/BoardPeriodSwitch";
import { ItemRow } from "@/components/feed/ItemRow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { byRankDesc, hasHeatData, sourceColor } from "@/lib/data";
import { markItemRead, showAllSources, useHiddenSources, useReadItems } from "@/lib/prefs";
import type { FeedItem, GroupId, SourceInfo } from "@/lib/types";
import type { WeeklyBoard, WeeklyBoardEntry } from "@/lib/weekly-board";
import { cn } from "@/lib/utils";

const BOARD_SIZE = 10;

const GROUP_CHIPS: { id: "all" | GroupId; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "github", label: "GitHub" },
  { id: "ai-news", label: "新闻" },
  { id: "official", label: "官方" },
  { id: "papers", label: "论文" },
  { id: "newsletter", label: "Newsletter" },
  { id: "cn", label: "中文" },
];

interface TopBoardProps {
  items: FeedItem[];
  /** 构建期汇总好的周榜候选池（已按 compareWeeklyEntries 全局排序） */
  weekly: WeeklyBoard;
  sources: SourceInfo[];
  /** 相对时间基准（generatedAt） */
  nowIso?: string;
}

const DAILY_HEAT_NOTE =
  "每条内容先在自己来源内按热度排名计分（第 1 名 100 分、第 2 名 90 分…），再按分数从高到低排；右侧徽章是各来源自己的原始热度（stars / points / 点击等），不同来源的数字不能直接比较；累计型数字（如总点击、被引次数）不参与计分。Newsletter、中文源与厂商官方暂未提供排名分，不进入按热度榜；把分组切到这三组时会改为按发布时间排列。";

const WEEKLY_HEAT_NOTE =
  "同一条内容每天在自己来源内按排名计分（第 1 名 100 分、第 2 名 90 分…），多天出现就累加，再按累计分从高到低排；「上榜 N 天」是出现过的归档天数；大徽章是累计分，小徽章仍是来源原始热度，不能直接比较；累计型数字不计分；底部细条是累计分相对最高累计分的比例。Newsletter、中文源与厂商官方暂未提供排名分，不计入累计分。";

/**
 * 全站热门总榜：日榜 / 周榜分段切换 + 分组筛选 + 信息源筛选联动。
 * - 日榜：按契约 v2 排序（heatScore 降序 → publishedAt 降序 → id），条宽取 heatScore（0-100，null → 0）。
 * - 周榜：近 7 天归档按 URL 合并后的累计名次分（totalScore / daysOn / scoredDays / bestScore），
 *   条宽取 totalScore 相对候选池最高累计分的比例；从未计分的条目排在后面、按发布时间倒序，不画条。
 * 两种榜单共用同一份分组与隐藏源筛选，切换时保留。
 */
export function TopBoard({ items, weekly, sources, nowIso }: TopBoardProps) {
  const [period, setPeriod] = useState<BoardPeriod>("daily");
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

  const weeklyScoped = useMemo(
    () =>
      weekly.entries.filter(
        (entry) => !hidden.has(entry.sourceId) && (activeGroup === "all" || entry.group === activeGroup),
      ),
    [weekly.entries, hidden, activeGroup],
  );
  const weeklyRanked = useMemo(() => weeklyScoped.slice(0, BOARD_SIZE), [weeklyScoped]);
  const weeklyScopeHasScore = useMemo(
    () => weeklyScoped.some((entry) => entry.scoredDays > 0),
    [weeklyScoped],
  );
  /** 周榜热度条口径：相对整张周榜候选池的最高累计分（不随分组 / 隐藏源变化，切筛选时条长不跳） */
  const weeklyPoolMaxScore = useMemo(() => {
    let maxScore = 0;
    for (const entry of weekly.entries) {
      if (entry.scoredDays > 0 && entry.totalScore > maxScore) maxScore = entry.totalScore;
    }
    return maxScore;
  }, [weekly.entries]);

  const weeklyArchiveEmpty = period === "weekly" && weekly.entries.length === 0;
  const listEmpty = period === "daily" ? ranked.length === 0 : weeklyRanked.length === 0;
  /** 当前分组在 feed 里一条都没有（例如刚接入、还没抓到内容的分组），空态补一句说明 */
  const activeGroupHasNoItems =
    activeGroup !== "all" && !items.some((item) => item.group === activeGroup);
  const weeklyDaysLabel = `近 ${weekly.windowDays} 天 · 已有 ${weekly.days.length} 天`;
  const weeklyTitleBadge =
    weekly.days.length > 0 ? `周榜 · 近 ${weekly.days.length} 天` : "周榜";
  const showLatestBadge =
    period === "daily"
      ? !scopeHasHeat
      : weeklyScoped.length > 0 && !weeklyScopeHasScore;

  return (
    <section
      aria-label="全站热门榜"
      className="reveal"
      style={{ "--reveal-delay": "160ms" } as CSSProperties}
    >
      <div className="mb-3">
        <div className="min-w-0">
          <p className="kicker flex items-center gap-2 text-[10px]">
            <span aria-hidden className="h-px w-4 bg-primary" />
            Ranking · 全站热度
          </p>
          <h2 className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[20px] font-semibold sm:text-[22px]">
            <Flame className="size-[18px] text-heat" aria-hidden />
            全站热门 Top {BOARD_SIZE}
            <Badge
              variant="heat"
              className="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-primary/20 ring-inset"
            >
              {period === "daily" ? "按热度" : weeklyTitleBadge}
            </Badge>
            {showLatestBadge && (
              <Badge
                variant="secondary"
                className="px-2 py-0.5 text-[11px] font-normal"
                title={
                  period === "weekly"
                    ? "近 7 天归档里这个范围没有带数值名次分的条目（如累计型来源），已按发布时间从新到旧排列"
                    : undefined
                }
              >
                按最新
              </Badge>
            )}
          </h2>
        </div>

        {/* 榜单周期（日榜 / 周榜）与分组 chips 同排：桌面左右分布，移动端自动折成两行 */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <BoardPeriodSwitch value={period} onChange={setPeriod} />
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
      </div>

      {/* 热度说明：始终可见的一行，日榜 / 周榜各自口径；避免误读为「跨来源直接比原始热度」 */}
      <p className="mb-3 flex items-start gap-2 rounded-lg border border-hairline-soft bg-surface-1/50 px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0 text-heat" aria-hidden />
        <span>
          {period === "daily" ? (
            DAILY_HEAT_NOTE
          ) : (
            <>
              <span className="me-1.5 inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-1.5 py-px text-[10.5px] leading-4 font-medium text-heat">
                {weekly.days.length < weekly.windowDays ? weeklyDaysLabel : `近 ${weekly.windowDays} 天`}
              </span>
              {WEEKLY_HEAT_NOTE}
            </>
          )}
        </span>
      </p>

      {weeklyArchiveEmpty ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <CalendarRange className="size-4" aria-hidden />
          </span>
          <p>还没有可用的归档，周榜暂时为空</p>
          <p className="mt-1 text-xs leading-relaxed">
            周榜由每天的归档累计而成，目前还没有读取到任何一天的归档数据；日榜不受影响。
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3 h-10 px-3 sm:h-8"
            onClick={() => setPeriod("daily")}
          >
            查看日榜
          </Button>
        </div>
      ) : listEmpty ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground">
          <span className="mb-2.5 flex size-9 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
            <EyeOff className="size-4" aria-hidden />
          </span>
          <p className="inline-flex items-center gap-2">
            {hidden.size > 0
              ? "这个范围下没有内容，可能是来源被隐藏了"
              : period === "weekly"
                ? `这个分组在近 ${weekly.windowDays} 天归档里没有内容`
                : "这个分组暂时没有内容"}
          </p>
          {hidden.size === 0 && activeGroupHasNoItems && (
            <p className="mt-1 text-xs leading-relaxed">刚接入的分组会在下一轮抓取后出现条目。</p>
          )}
          {hidden.size > 0 && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 h-10 px-3 sm:h-8"
              onClick={() => showAllSources()}
            >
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
            <span className="kicker text-[10px]">{period === "daily" ? "热度" : "累计分"}</span>
          </div>
          <ol>
            {period === "daily"
              ? ranked.map((item, index) => {
                  const source = sourceMap.get(item.sourceId);
                  const score = heatScoreValue(item);
                  return (
                    <li
                      key={item.id}
                      className="relative border-b border-hairline-soft last:border-b-0"
                    >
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
                })
              : weeklyRanked.map((entry, index) => {
                  const source = sourceMap.get(entry.sourceId);
                  const scored = entry.scoredDays > 0;
                  const barPercent = weeklyBarPercent(entry, weeklyPoolMaxScore);
                  const scoreTitle = scored
                    ? `近 ${weekly.days.length} 天归档累计 ${entry.totalScore} 分（${entry.scoredDays} 天计分；每天按来源内排名计分：第 1 名 100 分、第 2 名 90 分…）`
                    : `近 ${weekly.windowDays} 天归档里这条没有数值名次分（如累计型指标），排在计分条目之后按发布时间排列`;
                  return (
                    <li
                      key={entry.id}
                      className="relative border-b border-hairline-soft last:border-b-0"
                    >
                      <div className="relative">
                        <ItemRow
                          item={entry}
                          sourceLabel={source?.label ?? entry.sourceId}
                          sourceColor={sourceColor(entry.sourceId)}
                          sourceSite={source?.site}
                          rank={index + 1}
                          read={read.has(entry.id)}
                          onOpen={markItemRead}
                          nowIso={nowIso}
                          heatTitle="该来源自己的原始热度指标，与周榜累计分无关，不同来源不可直接比较"
                          metaBadge={
                            <span
                              className="shrink-0 rounded-full border border-hairline-soft bg-surface-2 px-1.5 py-px text-[10px] leading-4 text-ink-secondary"
                              title={`近 ${weekly.windowDays} 天归档里出现过 ${entry.daysOn} 天`}
                            >
                              上榜 {entry.daysOn} 天
                            </span>
                          }
                          scoreBadge={
                            scored ? (
                              <Badge
                                variant="heat"
                                className="num h-6 px-2 py-0 text-[11.5px] font-medium"
                                title={scoreTitle}
                              >
                                累计 {entry.totalScore} 分
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="h-6 rounded-md px-2 py-0 text-[11px] font-normal"
                                title={scoreTitle}
                              >
                                未计分
                              </Badge>
                            )
                          }
                        />
                        {/* 周榜条：宽度取 totalScore 相对候选池最高累计分的比例；未计分不画条 */}
                        {barPercent > 0 && (
                          <span
                            aria-hidden
                            className="pointer-events-none absolute inset-x-4 bottom-1.5 h-[2px] overflow-hidden rounded-full"
                          >
                            <span
                              className="bar-grow block h-full rounded-full bg-primary/60"
                              style={{
                                width: `${barPercent}%`,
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

/** 周榜条宽：totalScore 相对候选池最高累计分的比例（0-100）；从未计分 → 0（不画条） */
function weeklyBarPercent(entry: WeeklyBoardEntry, poolMaxScore: number): number {
  if (entry.scoredDays <= 0 || poolMaxScore <= 0) return 0;
  return Math.min(Math.max((entry.totalScore / poolMaxScore) * 100, 0), 100);
}
