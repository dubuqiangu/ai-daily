// 统一 HTTP 抓取：带 User-Agent、超时与重试（仅 5xx / 超时 / 网络错误重试，4xx 不重试）
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_ATTEMPTS = 2;
const RETRY_BASE_DELAY_MS = 1_000;
const RETRY_JITTER_MS = 1_000;

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class HttpError extends Error {
  readonly status: number;
  readonly url: string;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
    this.status = status;
    this.url = url;
  }
}

export interface FetchTextOptions {
  timeoutMs?: number;
  userAgent?: string;
  accept?: string;
  headers?: Record<string, string>;
  attempts?: number;
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof HttpError) return error.status >= 500;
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
  const { timeoutMs = DEFAULT_TIMEOUT_MS, userAgent = BROWSER_UA } = options;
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
      throw new HttpError(response.status, url);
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
  const attempts = Math.max(1, options.attempts ?? DEFAULT_ATTEMPTS);
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetchTextOnce(url, options);
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isRetryableError(error)) break;
      const waitMs = RETRY_BASE_DELAY_MS + Math.random() * RETRY_JITTER_MS;
      await delay(waitMs);
    }
  }
  throw lastError;
}

export async function fetchJson<T>(url: string, options?: FetchTextOptions): Promise<T> {
  return JSON.parse(await fetchTextWithRetry(url, options)) as T;
}
