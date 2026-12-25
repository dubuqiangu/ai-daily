import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SearchEmptyStateProps {
  /** 当前查询词（已去首尾空白）；为空表示分组内没有内容 */
  queryText: string;
  /** 当前选中的分组名；为 null 表示「全部」 */
  groupLabel: string | null;
  onClearQuery: () => void;
  onShowAllGroups: () => void;
}

/** 无匹配时的空态：说明搜了什么 + 清空搜索（若筛了分组再给「查看全部分组」） */
export function SearchEmptyState({
  queryText,
  groupLabel,
  onClearQuery,
  onShowAllGroups,
}: SearchEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-12 text-center text-sm text-muted-foreground">
      <span className="mb-3 flex size-10 items-center justify-center rounded-full border border-hairline-soft bg-surface-2">
        <SearchX className="size-4" aria-hidden />
      </span>
      {queryText ? (
        <p className="text-foreground">
          没有找到匹配「<span className="break-words">{queryText}</span>」的内容
          {groupLabel ? `（分组：${groupLabel}）` : ""}
        </p>
      ) : (
        <p className="text-foreground">「{groupLabel ?? "这个"}」分组暂时没有内容</p>
      )}
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        {queryText
          ? "可以换个更短的关键词、减少同时输入的关键词，或切换到全部分组再找找"
          : groupLabel
            ? "这个分组刚接入或本轮没有抓到内容，下一轮抓取后会出现；也可以先看看全部分组"
            : "可以换个更短的关键词，或检查一下拼写；多个词会要求同时命中"}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {queryText && (
          <Button variant="secondary" size="sm" className="h-10 px-3 sm:h-8" onClick={onClearQuery}>
            清空搜索
          </Button>
        )}
        {groupLabel && (
          <Button variant="secondary" size="sm" className="h-10 px-3 sm:h-8" onClick={onShowAllGroups}>
            查看全部分组
          </Button>
        )}
      </div>
    </div>
  );
}
