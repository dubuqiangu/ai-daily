import { useEffect, useRef, useState } from "react";
import { formatFull, isDataStale } from "@/lib/format";
import { useFeedRefresh } from "@/lib/refresh";
import { nextRefreshWindowAt } from "@/lib/refresh-schedule";
import { cn } from "@/lib/utils";

interface FreshnessNoticeProps {
  generatedAt: string;
}

/** 手动检查确认暂无新版本后，反馈先保留约 5 秒再整条隐藏提示条 */
const LATEST_FEEDBACK_VISIBLE_MS = 5000;

/**
 * 数据过期提示：静态站抓取时间写死在构建产物里，浏览时若距抓取已超过 6 小时就提示一下。
 * 首屏按未过期渲染（与服务端一致），挂载后在客户端判断；同时提供「立即刷新」检查新版本。
 * 手动确认暂无新版本后：反馈保留约 5 秒 → 整条提示隐藏（仅当前页面会话，不写 localStorage）
 * → 到下一次定时抓取窗口（UTC 偶数小时 :07 后 5 分钟）自动重新出现。
 */
export function FreshnessNotice({ generatedAt }: FreshnessNoticeProps) {
  const [stale, setStale] = useState(false);
  const [snoozed, setSnoozed] = useState(false);
  const snoozeTimerRef = useRef<number | null>(null);
  const { status, errorDetail, checkNow } = useFeedRefresh(generatedAt);

  useEffect(() => {
    const check = () => setStale(isDataStale(generatedAt));
    check();
    const timer = window.setInterval(check, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [generatedAt]);

  useEffect(() => {
    if (status !== "latest") return;
    const hideTimer = window.setTimeout(() => {
      setSnoozed(true);
      const nowMs = Date.now();
      const waitMs = Math.max(0, nextRefreshWindowAt(nowMs) - nowMs);
      if (snoozeTimerRef.current !== null) window.clearTimeout(snoozeTimerRef.current);
      snoozeTimerRef.current = window.setTimeout(() => {
        snoozeTimerRef.current = null;
        setSnoozed(false);
      }, waitMs);
    }, LATEST_FEEDBACK_VISIBLE_MS);
    // 只清理 5 秒隐藏定时器；「到期恢复」定时器不随 status 变化被清掉
    // （顶栏 RefreshButton 的静默检查可能把 store 的 latest 改回 idle，不能因此让提示条永远不回来）
    return () => window.clearTimeout(hideTimer);
  }, [status]);

  useEffect(() => {
    return () => {
      if (snoozeTimerRef.current !== null) {
        window.clearTimeout(snoozeTimerRef.current);
        snoozeTimerRef.current = null;
      }
    };
  }, []);

  if (!stale || snoozed) return null;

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
      ? `站点暂无新版本（最近一次抓取为 ${formatFull(generatedAt)}），定时任务可能延迟，稍后再试`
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
          最近一次抓取已超过 6 小时，内容可能不是最新。抓取由 GitHub Actions 定时触发，高峰时可能延迟或跳过；可点右侧按钮检查是否有新版本。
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
