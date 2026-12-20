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
    <div className="border-b border-hairline bg-surface-1 text-warning">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-xs leading-relaxed">
        <p>
          数据可能过期：最近一次抓取已超过 6 小时，内容可能不是最新。站点每 2 小时自动更新，可手动检查新版本。
        </p>
        <button
          type="button"
          onClick={() => void checkNow()}
          disabled={checking}
          aria-busy={checking}
          className={cn(
            "inline-flex min-h-10 items-center gap-1 rounded-md px-1.5 font-medium underline underline-offset-2 transition-colors hover:bg-warning/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-8",
            checking && "cursor-wait opacity-70",
          )}
        >
          {buttonLabel}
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
