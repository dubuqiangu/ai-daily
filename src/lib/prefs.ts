/**
 * 轻量偏好存储：localStorage + window 事件做跨岛同步。
 * 键约定：aidaily:*（主题 / 隐藏源 / 已读条目 / 信息源筛选面板展开状态）
 *
 * React 侧统一走 useSyncExternalStore（见 useHiddenSources / useReadItems / useTheme）：
 * server snapshot 返回稳定的空集合 / "dark"，SSR 安全，不会在 useState 初始化器里碰 localStorage。
 * 隐私模式或配额满导致 localStorage 读写失败时退回内存兜底，不崩溃。
 */
import { useSyncExternalStore } from "react";

const THEME_KEY = "aidaily:theme";
const HIDDEN_KEY = "aidaily:hidden-sources";
const READ_KEY = "aidaily:read-items";
const READ_LIMIT = 2000;

const PREFS_EVENT = "aidaily:prefs-changed";
/** 请求打开信息源筛选面板（桌面侧栏 / 移动端折叠区）：由 SourcePanel 监听，供失败源提示等位置跳转 */
export const OPEN_SOURCE_PANEL_EVENT = "aidaily:open-source-panel";
export type ThemeName = "dark" | "light";

/** server snapshot 必须是稳定引用，否则 React 会认为状态一直变化 */
const EMPTY_SET: ReadonlySet<string> = new Set();

/** localStorage 不可用时的内存兜底（值同 localStorage 的原始字符串） */
const memoryFallback = new Map<string, string>();

function readRaw(key: string): string | null {
  const fallback = memoryFallback.get(key);
  if (fallback !== undefined) return fallback;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, raw: string) {
  memoryFallback.delete(key);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // 隐私模式 / 配额满：留在内存里，当前页面仍可正常切换
    memoryFallback.set(key, raw);
  }
}

function emit() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PREFS_EVENT));
}

export function subscribePrefs(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key && memoryFallback.has(event.key)) memoryFallback.delete(event.key);
    listener();
  };
  window.addEventListener(PREFS_EVENT, listener);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(PREFS_EVENT, listener);
    window.removeEventListener("storage", handleStorage);
  };
}

/* ---------- 集合快照（每次 raw 变化才生成新 Set，保证引用稳定） ---------- */

const snapshotCache = new Map<string, { raw: string | null; value: ReadonlySet<string> }>();

function parseSet(raw: string | null): ReadonlySet<string> {
  if (!raw) return EMPTY_SET;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((entry): entry is string => typeof entry === "string"));
    }
  } catch {
    // 损坏的数据按空集合处理
  }
  return EMPTY_SET;
}

function getSetSnapshot(key: string): ReadonlySet<string> {
  const raw = readRaw(key);
  const cached = snapshotCache.get(key);
  if (cached && cached.raw === raw) return cached.value;
  const value = parseSet(raw);
  snapshotCache.set(key, { raw, value });
  return value;
}

function writeSet(key: string, values: ReadonlySet<string>) {
  writeRaw(key, JSON.stringify([...values]));
  emit();
}

function getServerSnapshot(): ReadonlySet<string> {
  return EMPTY_SET;
}

/* ---------- 主题 ---------- */

function getTheme(): ThemeName {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: ThemeName) {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = theme;
  writeRaw(THEME_KEY, theme);
  emit();
}

export function toggleTheme() {
  setTheme(getTheme() === "dark" ? "light" : "dark");
}

/** 服务端/首屏水合统一按深色渲染（head 内联脚本已提前设好 dataset.theme），水合后立刻校正 */
function getThemeServerSnapshot(): ThemeName {
  return "dark";
}

export function useTheme(): ThemeName {
  return useSyncExternalStore(subscribePrefs, getTheme, getThemeServerSnapshot);
}

/* ---------- 源显示/隐藏（按 sourceId 持久化） ---------- */

function getHiddenSources(): ReadonlySet<string> {
  return getSetSnapshot(HIDDEN_KEY);
}

function getHiddenSourcesSnapshot(): ReadonlySet<string> {
  return getSetSnapshot(HIDDEN_KEY);
}

export function useHiddenSources(): ReadonlySet<string> {
  return useSyncExternalStore(subscribePrefs, getHiddenSourcesSnapshot, getServerSnapshot);
}

export function setSourceHidden(sourceId: string, hidden: boolean) {
  const next = new Set(getHiddenSources());
  if (hidden) next.add(sourceId);
  else next.delete(sourceId);
  writeSet(HIDDEN_KEY, next);
}

export function showAllSources() {
  if (getHiddenSources().size === 0) return;
  writeSet(HIDDEN_KEY, new Set());
}

/* ---------- 信息源筛选面板的展开状态（本机记忆，默认收起） ---------- */

const SOURCE_PANEL_OPEN_KEY = "aidaily:source-panel-open";

/**
 * 默认收起：源列表较长，收起后侧栏更干净、首屏更聚焦；
 * 用户手动展开后记住选择，换页 / 下次打开保持展开。
 */
function getSourcePanelOpen(): boolean {
  return readRaw(SOURCE_PANEL_OPEN_KEY) === "1";
}

/** 服务端 / 首屏水合统一按默认收起渲染，水合后再校正为本机记忆值 */
function getSourcePanelOpenServerSnapshot(): boolean {
  return false;
}

export function useSourcePanelOpen(): readonly [boolean, (open: boolean) => void] {
  const open = useSyncExternalStore(subscribePrefs, getSourcePanelOpen, getSourcePanelOpenServerSnapshot);
  const setOpen = (next: boolean) => {
    if (getSourcePanelOpen() === next) return;
    writeRaw(SOURCE_PANEL_OPEN_KEY, next ? "1" : "0");
    emit();
  };
  return [open, setOpen] as const;
}

/* ---------- 已读（点开过的条目做淡化，营造「未读感」） ---------- */

function getReadItems(): ReadonlySet<string> {
  return getSetSnapshot(READ_KEY);
}

function getReadItemsSnapshot(): ReadonlySet<string> {
  return getSetSnapshot(READ_KEY);
}

export function useReadItems(): ReadonlySet<string> {
  return useSyncExternalStore(subscribePrefs, getReadItemsSnapshot, getServerSnapshot);
}

export function markItemRead(itemId: string) {
  const current = getReadItems();
  if (current.has(itemId)) return;
  const next = new Set(current);
  next.add(itemId);
  // 防止 localStorage 无限膨胀：超出上限就丢最早的记录
  if (next.size > READ_LIMIT) {
    const overflow = next.size - READ_LIMIT;
    let dropped = 0;
    for (const id of next) {
      if (dropped++ >= overflow) break;
      next.delete(id);
    }
  }
  writeSet(READ_KEY, next);
}
