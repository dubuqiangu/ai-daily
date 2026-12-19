/**
 * 检查站点是否有新版本（纯静态站的「刷新」能力）：
 * 构建期会额外产出 /meta.json（只有 generatedAt 等元信息）；
 * 客户端带时间戳 + cache: "no-store" 拉取，与页面里的抓取时间比较：
 *   - 远端更新 → 带缓存破坏参数刷新当前页，拿到新 HTML（偏好存在 localStorage，不受影响）
 *   - 相同     → 提示「已是最新数据」
 *   - 请求失败 → 明确报错，可重试
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { withBase } from "./url";

export interface FeedMeta {
  generatedAt: string;
}

export class FeedMetaError extends Error {}

/** 静默检查的最小间隔：页面重新可见且距上次检查超过 5 分钟才请求一次 */
const SILENT_CHECK_INTERVAL_MS = 5 * 60 * 1000;
/** 触发刷新前留一点时间让「正在刷新」提示显示出来 */
const RELOAD_DELAY_MS = 350;
/** 「已是最新」提示停留时间 */
const LATEST_FEEDBACK_MS = 3000;

export async function fetchFeedMeta(): Promise<FeedMeta> {
  const requestUrl = `${withBase("/meta.json")}?t=${Date.now()}`;
  let response: Response;
  try {
    response = await fetch(requestUrl, { cache: "no-store" });
  } catch {
    throw new FeedMetaError("网络不可用");
  }
  if (!response.ok) {
    throw new FeedMetaError(`站点返回 ${response.status}`);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new FeedMetaError("返回内容格式异常");
  }
  const generatedAt = (payload as { generatedAt?: unknown } | null)?.generatedAt;
  if (typeof generatedAt !== "string" || Number.isNaN(Date.parse(generatedAt))) {
    throw new FeedMetaError("返回内容缺少更新时间");
  }
  return { generatedAt };
}

/** 远端抓取时间是否比当前页面更新（任一时间非法都按「没有更新」处理） */
export function isRemoteNewer(remoteGeneratedAt: string, currentGeneratedAt: string): boolean {
  const remoteMs = Date.parse(remoteGeneratedAt);
  const currentMs = Date.parse(currentGeneratedAt);
  if (Number.isNaN(remoteMs) || Number.isNaN(currentMs)) return false;
  return remoteMs > currentMs;
}

/** 带缓存破坏参数替换当前地址（保留其他查询参数与 hash），确保拿到重新部署后的 HTML */
export function reloadWithFreshPage(): void {
  const url = new URL(window.location.href);
  url.searchParams.set("r", String(Date.now()));
  window.location.replace(url.toString());
}

export type FeedRefreshStatus = "idle" | "checking" | "latest" | "update-available" | "updating" | "error";

export interface FeedRefreshState {
  status: FeedRefreshStatus;
  /** 请求失败时的简短原因（仅 status === "error" 时有值） */
  errorDetail: string | null;
  /** 手动检查更新：检查中 → 有新版本则刷新 / 已是最新则短暂提示 / 失败可重试 */
  checkNow: () => Promise<void>;
  /** 立即刷新到新版本（用于「发现新版本」提示） */
  reloadNow: () => void;
  /** 关闭「发现新版本」提示，不打断当前阅读 */
  dismissUpdate: () => void;
}

interface UseFeedRefreshOptions {
  /** 是否在页面重新可见时静默检查（同一页面只需一个实例开启） */
  watchVisibility?: boolean;
}

export function useFeedRefresh(generatedAt: string, options: UseFeedRefreshOptions = {}): FeedRefreshState {
  const { watchVisibility = false } = options;
  const [status, setStatus] = useState<FeedRefreshStatus>("idle");
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const statusRef = useRef<FeedRefreshStatus>(status);
  statusRef.current = status;
  const latestTimerRef = useRef<number | null>(null);
  const reloadTimerRef = useRef<number | null>(null);
  const lastCheckRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    if (latestTimerRef.current !== null) {
      window.clearTimeout(latestTimerRef.current);
      latestTimerRef.current = null;
    }
    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
  }, []);

  const scheduleReload = useCallback(() => {
    clearTimers();
    setErrorDetail(null);
    setStatus("updating");
    reloadTimerRef.current = window.setTimeout(() => {
      reloadWithFreshPage();
    }, RELOAD_DELAY_MS);
  }, [clearTimers]);

  const reloadNow = useCallback(() => {
    scheduleReload();
  }, [scheduleReload]);

  const checkInternal = useCallback(
    async (mode: "manual" | "silent") => {
      const currentStatus = statusRef.current;
      if (currentStatus === "checking" || currentStatus === "updating") return;
      if (mode === "manual") {
        clearTimers();
        setErrorDetail(null);
        setStatus("checking");
      }
      lastCheckRef.current = Date.now();
      try {
        const meta = await fetchFeedMeta();
        lastCheckRef.current = Date.now();
        if (isRemoteNewer(meta.generatedAt, generatedAt)) {
          if (mode === "silent") {
            setStatus("update-available");
          } else {
            scheduleReload();
          }
          return;
        }
        if (mode === "manual") {
          setStatus("latest");
          latestTimerRef.current = window.setTimeout(() => {
            setStatus((previous) => (previous === "latest" ? "idle" : previous));
          }, LATEST_FEEDBACK_MS);
        } else {
          setStatus((previous) => (previous === "update-available" ? previous : "idle"));
        }
      } catch (error) {
        if (mode === "manual") {
          setErrorDetail(error instanceof FeedMetaError ? error.message : "网络异常");
          setStatus("error");
        }
        // 静默检查失败不打扰阅读
      }
    },
    [generatedAt, clearTimers, scheduleReload],
  );

  const checkNow = useCallback(async () => {
    await checkInternal("manual");
  }, [checkInternal]);

  const dismissUpdate = useCallback(() => {
    setStatus((previous) => (previous === "update-available" ? "idle" : previous));
  }, []);

  useEffect(() => {
    lastCheckRef.current = Date.now();
    return () => {
      if (latestTimerRef.current !== null) window.clearTimeout(latestTimerRef.current);
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!watchVisibility || typeof document === "undefined") return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheckRef.current < SILENT_CHECK_INTERVAL_MS) return;
      if (statusRef.current === "checking" || statusRef.current === "updating") return;
      void checkInternal("silent");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [watchVisibility, checkInternal]);

  return { status, errorDetail, checkNow, reloadNow, dismissUpdate };
}
