import { SEARCH_GROUP_CHIPS, type SearchGroupFilter } from "@/lib/search";
import { cn } from "@/lib/utils";

interface SearchGroupChipsProps {
  value: SearchGroupFilter;
  onChange: (group: SearchGroupFilter) => void;
}

/** 分组筛选胶囊：与 TopBoard 同一套外观与语义（aria-pressed，移动 40px / 桌面 32px） */
export function SearchGroupChips({ value, onChange }: SearchGroupChipsProps) {
  return (
    <nav
      className="flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-hairline-soft bg-surface-2/60 p-0.5"
      aria-label="按分组筛选搜索结果"
    >
      {SEARCH_GROUP_CHIPS.map((chip) => (
        <button
          key={chip.id}
          type="button"
          aria-pressed={value === chip.id}
          onClick={() => onChange(chip.id)}
          className={cn(
            "inline-flex h-10 shrink-0 items-center rounded-full px-3 text-xs whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8",
            value === chip.id
              ? "bg-surface-3 font-medium text-foreground shadow-[inset_0_1px_0_var(--edge-highlight)] ring-1 ring-hairline-strong"
              : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
          )}
        >
          {chip.label}
        </button>
      ))}
    </nav>
  );
}
