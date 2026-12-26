import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFeedRefresh } from "@/lib/refresh";
import { cn } from "@/lib/utils";

interface OverviewRefreshButtonProps {
  /** 当前页面构建时的抓取时间（与 /meta.json 比较，判断站点是否已发布新构建） */
  generatedAt: string;
}

/** 空闲时说明刷新到底做什么：纯静态站没有「重新生成」，只是检查远端是否已发布新构建 */
const HELPER_TEXT = "站点由 GitHub Actions 定时更新（可能延迟），这里只检查是否已有新构建。";

/**
 * 总览卡内的刷新控件（客户端岛）：
 *   点击 → 检查中 → 远端 generatedAt 更新则带缓存破坏参数重载当前页；
 *   暂无新版本短暂提示 3 秒后回落；失败给出原因并保留「重试」。
 * 顶栏 RefreshButton 已负责页面重新可见时的静默检查，这里不再开启 watchVisibility，避免重复请求 /meta.json。
 * 卡片主体是服务端直出 HTML，这个岛只负责按钮与一行状态文字。
 */
export function OverviewRefreshButton({ generatedAt }: OverviewRefreshButtonProps) {
  const { status, errorDetail, checkNow, reloadNow } = useFeedRefresh(generatedAt, {
    watchVisibility: false,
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
  const updateAvailable = status === "update-available";
  const busy = checking || updating;
  const isError = status === "error";

  const buttonLabel = updating ? "刷新中" : checking ? "检查中" : isError ? "重试" : "刷新";
  const ariaLabel = updating
    ? "正在刷新当前页"
    : checking
      ? "正在检查站点是否有新构建"
      : isError
        ? "重试检查站点是否有新构建"
        : "检查站点是否已发布新构建";

  const statusText =
    status === "latest" && latestVisible
      ? "暂无新版本，当前页就是最新一期"
      : updating
        ? "发现新构建，正在刷新当前页…"
        : updateAvailable
          ? "发现新构建，点击「刷新」即可载入"
          : isError
            ? `检查失败：${errorDetail ?? "网络异常"}，点「重试」再试一次`
            : checking
              ? "正在检查是否有新构建…"
              : null;

  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      {/* 说明与状态叠在同一格：有状态时替换说明但不改变高度，避免布局跳动 */}
      <div className="grid min-h-5 min-w-0 flex-1 text-xs leading-5">
        <p
          aria-hidden={statusText !== null}
          className={cn("col-start-1 row-start-1 text-muted-foreground", statusText && "invisible")}
        >
          {HELPER_TEXT}
        </p>
        <p
          role="status"
          aria-live="polite"
          className={cn("col-start-1 row-start-1", isError ? "text-warning" : "text-muted-foreground")}
        >
          {statusText}
        </p>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => (updateAvailable ? reloadNow() : void checkNow())}
        disabled={busy}
        aria-busy={busy}
        aria-label={ariaLabel}
        title="检查站点是否已发布新构建（站点由 GitHub Actions 定时更新，可能延迟）"
        className={cn(
          "h-10 min-w-10 shrink-0 self-end px-3 sm:h-8 sm:self-auto",
          isError && "border-warning/50 text-warning hover:border-warning/70",
        )}
      >
        <RefreshCw aria-hidden className={cn("size-3.5", busy && "animate-spin")} />
        {buttonLabel}
      </Button>
    </div>
  );
}
