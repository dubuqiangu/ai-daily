import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search as SearchIcon, X } from "lucide-react";
import { SearchEmptyState } from "@/components/search/SearchEmptyState";
import { SearchGroupChips } from "@/components/search/SearchGroupChips";
import { SearchGuide } from "@/components/search/SearchGuide";
import { SearchResults } from "@/components/search/SearchResults";
import { SearchStatusPanel } from "@/components/search/SearchStatusPanel";
import { Button } from "@/components/ui/button";
import { useReadItems } from "@/lib/prefs";
import {
  isSearchGroupFilter,
  searchEntries,
  searchGroupLabel,
  type SearchEntry,
  type SearchGroupFilter,
  type SearchIndex,
} from "@/lib/search";
import type { GroupId, SourceInfo } from "@/lib/types";
import { withBase } from "@/lib/url";

type LoadStatus = "loading" | "error" | "ready";

const SEARCH_INDEX_PATH = "/search-index.json";
const SUGGESTION_WORDS = ["AI", "OpenAI", "Agent", "开源", "论文"];
/** 每页渲染行数：不虚拟滚动，最多 466 行，先渲染 100 行，其余点「显示更多」 */
const PAGE_SIZE = 100;
/** 地址栏 ?q= / ?group= 同步防抖 */
const URL_SYNC_DELAY_MS = 150;

/**
 * 索引只在 /search/ 页挂载后按需拉取，成功后存在模块级变量里：
 * 同一页面会话内重复挂载或重试成功后再次渲染都不再发请求；失败不缓存，重试会重新拉取。
 */
let cachedIndexEntries: SearchEntry[] | null = null;

interface GlobalSearchProps {
  sources: SourceInfo[];
  /** 相对时间基准（generatedAt） */
  nowIso?: string;
}

/**
 * 全站搜索：挂载后拉取静态索引 → 标题 / 摘要 / 来源多词 AND 搜索 + 分组筛选 + URL 同步。
 * 搜索范围是全部条目，不受信息源隐藏设置影响；结果行复用 ItemRow，已读状态与全站一致。
 */
export function GlobalSearch({ sources, nowIso }: GlobalSearchProps) {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [entries, setEntries] = useState<SearchEntry[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<SearchGroupFilter>("all");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [urlReady, setUrlReady] = useState(false);
  const loadAttemptRef = useRef(0);
  const read = useReadItems();

  const loadIndex = useCallback(async () => {
    if (cachedIndexEntries) {
      setEntries(cachedIndexEntries);
      setErrorDetail(null);
      setStatus("ready");
      return;
    }
    const attempt = ++loadAttemptRef.current;
    setStatus("loading");
    setErrorDetail(null);
    try {
      const response = await fetch(withBase(SEARCH_INDEX_PATH));
      if (!response.ok) throw new Error(`服务器返回 ${response.status}`);
      const payload = (await response.json()) as SearchIndex | null;
      if (!payload || !Array.isArray(payload.entries)) throw new Error("索引格式不正确");
      if (attempt !== loadAttemptRef.current) return;
      cachedIndexEntries = payload.entries;
      setEntries(payload.entries);
      setStatus("ready");
    } catch (error) {
      if (attempt !== loadAttemptRef.current) return;
      setStatus("error");
      setErrorDetail(error instanceof Error ? error.message : "未知错误");
    }
  }, []);

  useEffect(() => {
    void loadIndex();
  }, [loadIndex]);

  // 地址栏恢复 ?q= 与 ?group=：SSR 阶段不知道查询串，水合后再读，避免首屏不一致
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialGroup = params.get("group");
    setQuery(params.get("q") ?? "");
    setGroup(isSearchGroupFilter(initialGroup) ? initialGroup : "all");
    setUrlReady(true);
  }, []);

  // 150ms 防抖把当前查询与分组写回地址栏（保留其他参数，空值删除），刷新 / 分享链接可还原
  useEffect(() => {
    if (!urlReady) return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const trimmedQuery = query.trim();
      if (trimmedQuery) url.searchParams.set("q", trimmedQuery);
      else url.searchParams.delete("q");
      if (group !== "all") url.searchParams.set("group", group);
      else url.searchParams.delete("group");
      if (url.toString() !== window.location.href) {
        window.history.replaceState(null, "", url.toString());
      }
    }, URL_SYNC_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query, group, urlReady]);

  // 查询或分组变化后回到第一页
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [query, group]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;
  const activeGroupLabel = searchGroupLabel(group);

  const scopedTotal = useMemo(
    () => (group === "all" ? entries.length : entries.filter((entry) => entry.group === group).length),
    [entries, group],
  );
  const results = useMemo(() => searchEntries(entries, query, group), [entries, query, group]);

  const clearQuery = useCallback(() => setQuery(""), []);
  const showAllGroups = useCallback(() => setGroup("all"), []);
  const showMore = useCallback(() => setVisibleLimit((current) => current + PAGE_SIZE), []);

  const showGuide = !hasQuery && group === "all";
  const resultsHeading = hasQuery ? "搜索结果" : `「${activeGroupLabel}」分组的全部内容`;

  return (
    <div data-global-search className="flex flex-col gap-4">
      {status !== "ready" ? (
        <SearchStatusPanel status={status} errorDetail={errorDetail} onRetry={() => void loadIndex()} />
      ) : (
        <>
          <div className="panel relative overflow-hidden p-3 sm:p-4">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/45 to-transparent"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-0 flex-1">
                <SearchIcon
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-tertiary"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="搜索全部内容"
                  placeholder="搜索标题、摘要或来源…"
                  autoComplete="off"
                  className="h-12 w-full rounded-xl border border-hairline bg-background/70 ps-10 pe-4 text-[15px] text-foreground shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)] outline-none transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/40 sm:h-11 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                />
              </label>
              {query.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-12 shrink-0 gap-1 px-3.5 text-xs sm:h-11"
                  onClick={clearQuery}
                >
                  <X aria-hidden className="size-3.5" />
                  清空搜索
                </Button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <SearchGroupChips value={group} onChange={setGroup} />
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                覆盖全部 <span className="num text-foreground">{entries.length}</span>{" "}
                条内容，不受「信息源筛选」里的隐藏设置影响。
              </p>
            </div>
          </div>

          <p
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-0.5 text-xs text-muted-foreground"
          >
            {hasQuery ? (
              <>
                <span>
                  找到 <span className="num font-medium text-foreground">{results.length}</span> / 共{" "}
                  <span className="num font-medium text-foreground">{scopedTotal}</span> 条
                </span>
                <span aria-hidden className="text-hairline-tertiary">
                  ·
                </span>
                <span className="break-all">搜索「{trimmedQuery}」</span>
                {group !== "all" && (
                  <>
                    <span aria-hidden className="text-hairline-tertiary">
                      ·
                    </span>
                    <span>分组：{activeGroupLabel}</span>
                  </>
                )}
              </>
            ) : (
              <>
                <span>
                  共 <span className="num font-medium text-foreground">{scopedTotal}</span> 条
                </span>
                <span aria-hidden className="text-hairline-tertiary">
                  ·
                </span>
                <span>{group === "all" ? "全部内容" : `分组：${activeGroupLabel}`}</span>
              </>
            )}
          </p>

          {showGuide ? (
            <SearchGuide
              total={entries.length}
              suggestions={SUGGESTION_WORDS}
              onPickSuggestion={setQuery}
              previewEntries={results.slice(0, 10)}
              sources={sources}
              read={read}
              nowIso={nowIso}
            />
          ) : results.length === 0 ? (
            <SearchEmptyState
              queryText={trimmedQuery}
              groupLabel={group === "all" ? null : activeGroupLabel}
              onClearQuery={clearQuery}
              onShowAllGroups={showAllGroups}
            />
          ) : (
            <section aria-label="搜索结果" className="flex flex-col gap-3">
              <h2 className="flex items-baseline gap-2 text-[17px] font-semibold">
                <span aria-hidden className="h-px w-4 self-center bg-primary" />
                {resultsHeading}
              </h2>
              <SearchResults
                entries={results}
                sources={sources}
                read={read}
                nowIso={nowIso}
                visibleCount={visibleLimit}
                onShowMore={showMore}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
