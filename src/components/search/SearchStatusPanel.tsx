import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SearchStatusPanelProps {
  status: "loading" | "error";
  errorDetail: string | null;
  onRetry: () => void;
}

/** 索引加载中 / 加载失败：加载成功前不显示输入框，失败时给出原因与「重试」 */
export function SearchStatusPanel({ status, errorDetail, onRetry }: SearchStatusPanelProps) {
  if (status === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-hairline bg-surface-1/50 px-4 py-12 text-sm text-muted-foreground"
      >
        <Loader2 aria-hidden className="size-4 animate-spin text-heat" />
        正在加载索引…
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-xl border border-dashed border-hairline bg-surface-1/50 px-6 py-10 text-center text-sm text-muted-foreground"
    >
      <p className="text-foreground">搜索索引加载失败{errorDetail ? `：${errorDetail}` : ""}</p>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        静态站点通常是网络抖动，可以稍后点下面按钮重试；也可以先去阅读每日摘要或分组列表。
      </p>
      <Button variant="secondary" size="sm" className="mt-4 h-10 px-3 sm:h-8" onClick={onRetry}>
        重试
      </Button>
    </div>
  );
}
