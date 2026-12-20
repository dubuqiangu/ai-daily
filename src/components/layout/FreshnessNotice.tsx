import { useEffect, useState } from "react";
import { isDataStale } from "@/lib/format";
import { useFeedRefresh } from "@/lib/refresh";
import { cn } from "@/lib/utils";

interface FreshnessNoticeProps {
  generatedAt: string;
}

/**
 * 数据过期提示：静态站抓取时间写死在构建产物里，浏览时若距抓取已超过 6 小时就提示一下。
 * 首屏按未过期渲染（与服务端一致），挂载后在客户端判断；同时提供「立即刷新」检查新版本。
 */
export function FreshnessNotice({ generatedAt }: FreshnessNoticeProps) {
  const [stale, setStale] = useState(false);
  const { status, errorDetail, checkNow } = useFeedRefresh(generatedAt);

  useEffect(() => {
    const check = () => setStale(isDataStale(generatedAt));
    check();
    const timer = window.setInterval(check, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [generatedAt]);

  if (!stale) return null;

  const checking = status === "checking" || status === "updating";
  const buttonLabel = checking
    ? status === "updating"
      ? "正在刷新…"
      : "检查中…"
    : status === "error"
      ? "重试检查更新"
      : "立即刷新";
  const feedback =
    status === "latest"
      ? "已是最新，站点每 2 小时自动更新，稍后再来看看"
      : status === "error"
        ? `检查更新失败${errorDetail ? `（${errorDetail}）` : ""}，请重试`
        : status === "updating"
          ? "发现新版本，正在刷新…"
          : null;

  return (
    <div className="border-b border-warning/20 bg-warning/[0.055]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-warning">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3.5"
            aria-hidden
          >
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
          数据可能过期：
        </span>
        <p className="min-w-0 flex-1">
          最近一次抓取已超过 6 小时，内容可能不是最新。站点每 2 小时自动更新，可手动检查新版本。
        </p>
        <button
          type="button"
          onClick={() => void checkNow()}
          disabled={checking}
          aria-busy={checking}
          className={cn(
            "inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 font-medium text-warning transition-colors hover:border-warning/50 hover:bg-warning/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-7",
            checking && "cursor-wait opacity-70",
          )}
        >
          {buttonLabel}
          {!checking && <span aria-hidden>→</span>}
        </button>
        {feedback && (
          <span role="status" aria-live="polite" className="text-warning">
            {feedback}
          </span>
        )}
      </div>
    </div>
  );
}
