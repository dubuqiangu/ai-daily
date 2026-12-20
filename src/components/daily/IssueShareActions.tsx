import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { withBase } from "@/lib/url";
import { cn } from "@/lib/utils";

interface IssueShareActionsProps {
  /** 站内路径（不含部署 base，如 /daily/2026-12-20/ 或 /）；只在点击时才与 location.origin 拼成绝对地址 */
  path: string;
  /** 分享面板标题（通常是当前页面 title） */
  title: string;
}

const COPY_RESET_MS = 2000;
const COPY_SUCCESS_MESSAGE = "已复制本期链接";
const COPY_FAILURE_MESSAGE = "复制失败，请手动复制地址栏链接";

type CopyStatus = "idle" | "copied" | "failed";

/** 点击时把站内路径拼成永久地址；SSR 阶段不读取 location，避免水合不一致 */
function buildPermanentUrl(path: string): string {
  return new URL(withBase(path), window.location.origin).toString();
}

/** 先走 Clipboard API；被拒绝或不可用时退回 execCommand("copy")，两者都失败返回 false */
async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator.clipboard?.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 权限被拒或非安全上下文时继续尝试下面的回退方案
    }
  }
  try {
    const stagingTextarea = document.createElement("textarea");
    stagingTextarea.value = text;
    stagingTextarea.setAttribute("readonly", "");
    stagingTextarea.style.position = "fixed";
    stagingTextarea.style.top = "0";
    stagingTextarea.style.left = "0";
    stagingTextarea.style.opacity = "0";
    document.body.appendChild(stagingTextarea);
    try {
      stagingTextarea.select();
      stagingTextarea.setSelectionRange(0, text.length);
      return document.execCommand("copy");
    } finally {
      stagingTextarea.remove();
    }
  } catch {
    return false;
  }
}

/**
 * 日报传播行里的客户端部分：复制本期链接 +（浏览器支持时）系统分享 + 状态文本。
 * 「分享」只在 navigator.share 可用且处于安全上下文时渲染（水合后才出现，SSR 不输出）；
 * 纯 Astro 的「RSS 订阅」链接由外层 IssueShareBar.astro 并排渲染。
 */
export function IssueShareActions({ path, title }: IssueShareActionsProps) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [canShare, setCanShare] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof navigator.share === "function" && window.isSecureContext) setCanShare(true);
  }, []);

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    },
    [],
  );

  const handleCopy = useCallback(async () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    const copied = await copyTextToClipboard(buildPermanentUrl(path));
    setCopyStatus(copied ? "copied" : "failed");
    if (copied) {
      resetTimerRef.current = window.setTimeout(() => {
        setCopyStatus("idle");
        resetTimerRef.current = null;
      }, COPY_RESET_MS);
    }
  }, [path]);

  const handleShare = useCallback(async () => {
    try {
      await navigator.share({ title, url: buildPermanentUrl(path) });
    } catch (error) {
      // 用户取消系统分享面板（AbortError）不算失败，不显示任何错误；其他失败同样不打断阅读
      if (error instanceof Error && error.name === "AbortError") return;
    }
  }, [path, title]);

  const statusMessage =
    copyStatus === "copied"
      ? COPY_SUCCESS_MESSAGE
      : copyStatus === "failed"
        ? COPY_FAILURE_MESSAGE
        : "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        onClick={() => void handleCopy()}
        className="h-10 px-3 text-xs sm:h-8"
      >
        {copyStatus === "copied" ? (
          <Check aria-hidden className="size-3.5 text-heat" />
        ) : (
          <Copy aria-hidden className="size-3.5" />
        )}
        复制本期链接
      </Button>

      {canShare && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => void handleShare()}
          className="h-10 px-3 text-xs sm:h-8"
        >
          <Share2 aria-hidden className="size-3.5" />
          分享
        </Button>
      )}

      {/* 状态区常驻 DOM（空时视觉隐藏），确保读屏能播报后插入的文案 */}
      <span
        role="status"
        aria-live="polite"
        className={cn(
          "text-xs leading-relaxed",
          statusMessage ? "text-heat" : "sr-only",
          copyStatus === "failed" && "text-warning",
        )}
      >
        {statusMessage}
      </span>
    </div>
  );
}
