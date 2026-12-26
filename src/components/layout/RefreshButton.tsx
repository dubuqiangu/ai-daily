import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFeedRefresh } from "@/lib/refresh";
import { cn } from "@/lib/utils";

interface RefreshButtonProps {
  /** 当前页面构建时的抓取时间（用来判断远端是否有更新） */
  generatedAt: string;
}

/**
 * 检查更新按钮（放在 Header 右侧，靠近抓取时间与主题切换）：
 *   点击 → 检查中（spinner / 禁用）→ 有新版本则带缓存破坏参数刷新当前页；
 *   暂无新版本则在顶栏短暂提示 3 秒后回落；失败给出原因并可重试；
 *   页面重新可见且距上次检查超过 5 分钟时静默检查，有新版本只提示「发现新版本，点击刷新」。
 * 移动端只显示图标（aria-label / title 提供完整名称），桌面显示「刷新」文字。
 */
export function RefreshButton({ generatedAt }: RefreshButtonProps) {
  const { status, errorDetail, checkNow, reloadNow, dismissUpdate } = useFeedRefresh(generatedAt, {
    watchVisibility: true,
  });
  const [latestVisible, setLatestVisible] = useState(false);

  useEffect(() => {
    if (status !== "latest") {
      setLatestVisible(false);
      return;
    }
    setLatestVisible(true);
    const timer = window.setTimeout(() => setLatestVisible(false), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const checking = status === "checking";
  const updating = status === "updating";
  const busy = checking || updating;
  const isError = status === "error";

  const label = updating ? "正在刷新" : checking ? "检查中" : isError ? "重试" : "刷新";
  const ariaLabel = updating ? "正在刷新页面" : checking ? "正在检查更新" : isError ? "重试检查更新" : "刷新数据";

  const feedback =
    status === "latest" && latestVisible
      ? "暂无新版本"
      : updating
        ? "发现新版本，正在刷新…"
        : isError
          ? `检查更新失败${errorDetail ? `（${errorDetail}）` : ""}，请点「重试」`
          : null;

  return (
    <div className="relative flex items-center">
      <Button
        variant="ghost"
        size="sm"
        className="h-10 min-w-10 gap-1 px-2 text-xs sm:h-8 sm:min-w-8"
        onClick={() => void checkNow()}
        disabled={busy}
        aria-busy={busy}
        aria-label={ariaLabel}
        title={`${ariaLabel}（站点由 GitHub Actions 定时更新，可能延迟）`}
      >
        <RefreshCw aria-hidden className={cn("size-3.5", checking && "animate-spin")} />
        <span className="hidden sm:inline">{label}</span>
      </Button>

      {feedback && (
        <span
          role="status"
          aria-live="polite"
          className={cn(
            "absolute top-full right-0 z-50 mt-1.5 w-max max-w-56 rounded-lg border border-hairline-strong bg-popover px-2.5 py-1.5 text-xs leading-relaxed shadow-[var(--shadow-panel)]",
            isError ? "border-warning/40 text-warning" : "text-muted-foreground",
          )}
        >
          {feedback}
        </span>
      )}

      {status === "update-available" && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-3 bottom-3 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl border border-hairline-strong bg-popover px-3 py-2 text-xs shadow-[var(--shadow-raised)] sm:right-4 sm:bottom-4"
        >
          <span className="font-medium text-foreground">发现新版本</span>
          <button
            type="button"
            onClick={reloadNow}
            className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-accent-hover active:bg-accent-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            点击刷新
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="暂不刷新，关闭提示"
            className="inline-flex h-8 items-center rounded-md px-2 text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            关闭
          </button>
        </div>
      )}
    </div>
  );
}
