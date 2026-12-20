import { SearchResults } from "@/components/search/SearchResults";
import type { SearchEntry } from "@/lib/search";
import type { SourceInfo } from "@/lib/types";

const GUIDE_PREVIEW_COUNT = 10;

interface SearchGuideProps {
  /** 索引总条数（全站，不受分组影响） */
  total: number;
  suggestions: string[];
  onPickSuggestion: (word: string) => void;
  /** 空查询时按默认热度排序的结果，取前 10 条作为「先看看这些」 */
  previewEntries: SearchEntry[];
  sources: SourceInfo[];
  read: ReadonlySet<string>;
  nowIso?: string;
}

/** 空查询 + 全部分组时的引导：提示可搜索范围 + 建议词 + 前 10 条内容预览，不留空白页 */
export function SearchGuide({
  total,
  suggestions,
  onPickSuggestion,
  previewEntries,
  sources,
  read,
  nowIso,
}: SearchGuideProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="relative overflow-hidden rounded-xl border border-dashed border-hairline-soft bg-surface-1/50 px-4 py-7 text-center">
        <p className="kicker text-[10px]">Search Tips</p>
        <p className="mt-2 text-[15px] font-medium text-foreground">
          输入关键词，搜索全部 <span className="num text-heat">{total}</span> 条内容
        </p>
        <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-muted-foreground">
          会同时搜索标题、摘要和来源名；多个词要求全部命中（中文按片段、英文按整词，如「OpenAI 论文」）。
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-xs text-muted-foreground">试试：</span>
          {suggestions.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => onPickSuggestion(word)}
              className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-hairline bg-surface-1 px-3 text-xs text-muted-foreground outline-none transition-all duration-150 hover:border-primary/40 hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8 sm:min-w-8"
            >
              {word}
            </button>
          ))}
        </div>
      </div>

      {previewEntries.length > 0 && (
        <section aria-label="先看看这些">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold">
              <span aria-hidden className="h-px w-4 bg-primary" />
              先看看这些
            </h2>
            <span className="text-xs text-muted-foreground">
              按热度排序的前 {Math.min(GUIDE_PREVIEW_COUNT, previewEntries.length)} 条
            </span>
          </div>
          <SearchResults entries={previewEntries} sources={sources} read={read} nowIso={nowIso} visibleCount={GUIDE_PREVIEW_COUNT} />
        </section>
      )}
    </div>
  );
}
