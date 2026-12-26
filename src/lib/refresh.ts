/**
 * 检查站点是否有新版本（纯静态站的「刷新」能力）：
 * 构建期会额外产出 /meta.json（只有 generatedAt 等元信息）；
 * 客户端带时间戳 + cache: "no-store" 拉取，与页面里的抓取时间比较：
 *   - 远端更新 → 带缓存破坏参数刷新当前页，拿到新 HTML（偏好存在 localStorage，不受影响）
 *   - 相同     → 提示「已是最新数据」
 *   - 请求失败 → 明确报错，可重试
 *
 * 状态放在模块级 store（useSyncExternalStore）：RefreshButton 与 FreshnessNotice 两个岛共享同一份
 * status / errorDetail，任一入口点刷新后另一处同步更新；不读写 localStorage，SSR 使用稳定初始快照。
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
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

/* ---------- 模块级共享状态（useSyncExternalStore 数据源） ---------- */

interface FeedRefreshStoreState {
  status: FeedRefreshStatus;
  errorDetail: string | null;
}

/** server snapshot 必须是稳定引用，否则 React 会认为状态一直变化 */
const INITIAL_FEED_REFRESH_STATE: FeedRefreshStoreState = { status: "idle", errorDetail: null };
let storeState: FeedRefreshStoreState = INITIAL_FEED_REFRESH_STATE;
const listeners = new Set<() => void>();
let latestTimerId: number | null = null;
let reloadTimerId: number | null = null;
let lastCheckAt = 0;

function setStoreState(patch: Partial<FeedRefreshStoreState>): void {
  const next = { ...storeState, ...patch };
  if (next.status === storeState.status && next.errorDetail === storeState.errorDetail) return;
  storeState = next;
  for (const listener of listeners) listener();
}

function subscribeFeedRefresh(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getFeedRefreshSnapshot(): FeedRefreshStoreState {
  return storeState;
}

function getFeedRefreshServerSnapshot(): FeedRefreshStoreState {
  return INITIAL_FEED_REFRESH_STATE;
}

function clearRefreshTimers(): void {
  if (typeof window === "undefined") return;
  if (latestTimerId !== null) {
    window.clearTimeout(latestTimerId);
    latestTimerId = null;
  }
  if (reloadTimerId !== null) {
    window.clearTimeout(reloadTimerId);
    reloadTimerId = null;
  }
}

function scheduleReload(): void {
  clearRefreshTimers();
  setStoreState({ status: "updating", errorDetail: null });
  reloadTimerId = window.setTimeout(() => {
    reloadTimerId = null;
    reloadWithFreshPage();
  }, RELOAD_DELAY_MS);
}

/** 立即刷新到新版本（模块级稳定引用） */
export function reloadNow(): void {
  scheduleReload();
}

/** 关闭「发现新版本」提示（模块级稳定引用） */
export function dismissUpdate(): void {
  if (storeState.status !== "update-available") return;
  setStoreState({ status: "idle" });
}

/** 手动检查更新（模块级稳定引用；调用方用当前页面的 generatedAt 绑定） */
export function checkNow(generatedAt: string): Promise<void> {
  return checkInternal("manual", generatedAt);
}

async function checkInternal(mode: "manual" | "silent", generatedAt: string): Promise<void> {
  const currentStatus = storeState.status;
  if (currentStatus === "checking" || currentStatus === "updating") return;
  if (mode === "manual") {
    clearRefreshTimers();
    setStoreState({ status: "checking", errorDetail: null });
  }
  lastCheckAt = Date.now();
  try {
    const meta = await fetchFeedMeta();
    lastCheckAt = Date.now();
    if (isRemoteNewer(meta.generatedAt, generatedAt)) {
      if (mode === "silent") setStoreState({ status: "update-available" });
      else scheduleReload();
      return;
    }
    if (mode === "manual") {
      setStoreState({ status: "latest" });
      if (latestTimerId !== null) window.clearTimeout(latestTimerId);
      latestTimerId = window.setTimeout(() => {
        latestTimerId = null;
        if (storeState.status === "latest") setStoreState({ status: "idle" });
      }, LATEST_FEEDBACK_MS);
    } else if (storeState.status !== "update-available") {
      setStoreState({ status: "idle" });
    }
  } catch (error) {
    if (mode === "manual") {
      setStoreState({
        status: "error",
        errorDetail: error instanceof FeedMetaError ? error.message : "网络异常",
      });
    }
    // 静默检查失败不打扰阅读
  }
}

export function useFeedRefresh(generatedAt: string, options: UseFeedRefreshOptions = {}): FeedRefreshState {
  const { watchVisibility = false } = options;
  const { status, errorDetail } = useSyncExternalStore(
    subscribeFeedRefresh,
    getFeedRefreshSnapshot,
    getFeedRefreshServerSnapshot,
  );

  const boundCheckNow = useCallback(async () => {
    await checkInternal("manual", generatedAt);
  }, [generatedAt]);

  useEffect(() => {
    lastCheckAt = Date.now();
  }, []);

  useEffect(() => {
    if (!watchVisibility || typeof document === "undefined") return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheckAt < SILENT_CHECK_INTERVAL_MS) return;
      if (storeState.status === "checking" || storeState.status === "updating") return;
      void checkInternal("silent", generatedAt);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [watchVisibility, generatedAt]);

  return { status, errorDetail, checkNow: boundCheckNow, reloadNow, dismissUpdate };
}
