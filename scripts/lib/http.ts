// 统一 HTTP 抓取：可识别 User-Agent、超时与重试
//
// 为什么用可识别 UA 而不是浏览器 UA：伪装成浏览器会隐藏抓取者身份，既不符合多数源站的
// 善意使用预期，出问题时对方也无从联系项目维护者。这里使用带项目地址的自定义 UA，
// 便于源站识别与放行；若个别源拦截该 UA，可通过环境变量 FETCH_USER_AGENT 临时覆盖，无需改代码。
//
// 重试策略：仅对 408 / 429 / 5xx 与网络错误/超时重试（其余 4xx 不重试）；
// 有 Retry-After 时优先遵守（上限 MAX_RETRY_AFTER_MS），否则线性退避 + 随机抖动。
const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_ATTEMPTS = 3;
export const RETRY_BASE_DELAY_MS = 800;
export const RETRY_JITTER_MS = 1_200;
export const MAX_RETRY_AFTER_MS = 10_000;

export const DEFAULT_USER_AGENT = "ai-daily-fetcher/1.0 (+https://github.com/dubuqiangu/ai-daily)";

/** 解析实际使用的 UA：显式传入 > 环境变量 FETCH_USER_AGENT > 默认可识别 UA */
export function resolveUserAgent(override?: string): string {
  const trimmedOverride = override?.trim();
  if (trimmedOverride) return trimmedOverride;
  const fromEnv = process.env.FETCH_USER_AGENT?.trim();
  if (fromEnv) return fromEnv;
  return DEFAULT_USER_AGENT;
}

export class HttpError extends Error {
  readonly status: number;
  readonly url: string;
  readonly retryAfterMs: number | null;
  constructor(status: number, url: string, retryAfterMs: number | null = null) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
    this.status = status;
    this.url = url;
    this.retryAfterMs = retryAfterMs;
  }
}

export interface FetchTextOptions {
  timeoutMs?: number;
  userAgent?: string;
  accept?: string;
  headers?: Record<string, string>;
  attempts?: number;
}

function clampRetryAfterMs(ms: number): number {
  if (!Number.isFinite(ms)) return MAX_RETRY_AFTER_MS;
  return Math.min(Math.max(0, Math.round(ms)), MAX_RETRY_AFTER_MS);
}

/**
 * 解析 Retry-After 响应头，返回毫秒数（已 clamp 到 [0, MAX_RETRY_AFTER_MS]）。
 * 支持秒数（如 "120"、"1.5"）与 HTTP-date（如 "Wed, 21 Oct 2015 07:28:00 GMT"）。
 * 空值、非法值、负数、无法解析的日期返回 null；已过去的日期返回 0（可立即重试）。
 */
export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (headerValue == null) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("-") || trimmed.startsWith("+")) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds)) return null;
    return clampRetryAfterMs(seconds * 1_000);
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isNaN(targetMs)) return null;
  const waitMs = targetMs - nowMs;
  if (waitMs <= 0) return 0;
  return clampRetryAfterMs(waitMs);
}

/** 仅 408 / 429 / 5xx 值得重试；其余 4xx（含 400/403/404）不重试 */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 408 || status >= 500;
}

/**
 * 计算第 attempt 次重试前的等待毫秒数（attempt 从 1 开始）。
 * 有合法 Retry-After 时直接采用（0 也允许），否则用线性退避 + 随机抖动；结果受 MAX_RETRY_AFTER_MS 约束。
 */
export function computeRetryDelayMs(attempt: number, retryAfterMs?: number | null): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  if (retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
    return Math.min(Math.round(retryAfterMs), MAX_RETRY_AFTER_MS);
  }
  const backoffMs = RETRY_BASE_DELAY_MS * safeAttempt + Math.random() * RETRY_JITTER_MS;
  return Math.min(backoffMs, MAX_RETRY_AFTER_MS);
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof HttpError) return isRetryableStatus(error.status);
  // 超时（AbortError）与网络错误（TypeError / 系统错误）都可重试
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function defaultAcceptHeader(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname === "api.github.com") return "application/vnd.github+json";
  } catch {
    // URL 非法时走默认值
  }
  return "*/*";
}

async function fetchTextOnce(url: string, options: FetchTextOptions): Promise<string> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const userAgent = resolveUserAgent(options.userAgent);
  const accept = options.accept ?? defaultAcceptHeader(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": userAgent, Accept: accept, ...(options.headers ?? {}) },
      redirect: "follow",
    });
    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
      throw new HttpError(response.status, url, retryAfterMs);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchText(url: string, options: FetchTextOptions = {}): Promise<string> {
  return fetchTextOnce(url, options);
}

export async function fetchTextWithRetry(url: string, options: FetchTextOptions = {}): Promise<string> {
  const attempts = Math.max(1, Math.floor(options.attempts ?? DEFAULT_ATTEMPTS));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetchTextOnce(url, options);
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isRetryableError(error)) break;
      const retryAfterMs = error instanceof HttpError ? error.retryAfterMs : null;
      await delay(computeRetryDelayMs(attempt, retryAfterMs));
    }
  }
  throw lastError;
}

export async function fetchJson<T>(url: string, options?: FetchTextOptions): Promise<T> {
  return JSON.parse(await fetchTextWithRetry(url, options)) as T;
}
