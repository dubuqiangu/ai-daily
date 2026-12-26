import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_USER_AGENT,
  HttpError,
  MAX_RETRY_AFTER_MS,
  RETRY_BASE_DELAY_MS,
  RETRY_JITTER_MS,
  computeRetryDelayMs,
  isRetryableStatus,
  parseRetryAfterMs,
  resolveUserAgent,
} from "../scripts/lib/http.ts";

test("DEFAULT_USER_AGENT 是可识别 UA 且包含项目地址，不再是浏览器 UA", () => {
  assert.match(DEFAULT_USER_AGENT, /github\.com\/dubuqiangu\/ai-daily/);
  assert.match(DEFAULT_USER_AGENT, /^ai-daily-fetcher\//);
  assert.doesNotMatch(DEFAULT_USER_AGENT, /Mozilla\/5\.0/);
});

test("resolveUserAgent 显式传入 > 环境变量 FETCH_USER_AGENT > 默认 UA", () => {
  const originalEnv = process.env.FETCH_USER_AGENT;
  try {
    delete process.env.FETCH_USER_AGENT;
    assert.equal(resolveUserAgent(), DEFAULT_USER_AGENT);
    assert.equal(resolveUserAgent("   "), DEFAULT_USER_AGENT);

    process.env.FETCH_USER_AGENT = "  custom-env-agent/2.0  ";
    assert.equal(resolveUserAgent(), "custom-env-agent/2.0");
    assert.equal(resolveUserAgent("explicit-agent/3.0"), "explicit-agent/3.0");

    process.env.FETCH_USER_AGENT = "   ";
    assert.equal(resolveUserAgent(), DEFAULT_USER_AGENT);
  } finally {
    if (originalEnv === undefined) delete process.env.FETCH_USER_AGENT;
    else process.env.FETCH_USER_AGENT = originalEnv;
  }
});

test("parseRetryAfterMs 解析秒数为毫秒", () => {
  assert.equal(parseRetryAfterMs("5"), 5_000);
  assert.equal(parseRetryAfterMs(" 2 "), 2_000);
});

test("parseRetryAfterMs 解析小数秒", () => {
  assert.equal(parseRetryAfterMs("1.5"), 1_500);
});

test("parseRetryAfterMs 的 0 返回 0（可立即重试）", () => {
  assert.equal(parseRetryAfterMs("0"), 0);
});

test("parseRetryAfterMs 解析未来的 HTTP-date 为相对毫秒", () => {
  const nowMs = Date.parse("2026-12-26T00:00:00Z");
  assert.equal(parseRetryAfterMs("Sat, 26 Dec 2026 00:00:05 GMT", nowMs), 5_000);
});

test("parseRetryAfterMs 对已过去的 HTTP-date 返回 0", () => {
  const nowMs = Date.parse("2026-12-26T00:00:00Z");
  assert.equal(parseRetryAfterMs("Fri, 25 Dec 2026 23:59:00 GMT", nowMs), 0);
  assert.equal(parseRetryAfterMs("Sat, 26 Dec 2026 00:00:00 GMT", nowMs), 0);
});

test("parseRetryAfterMs 对空值、非法字符串、负数返回 null", () => {
  assert.equal(parseRetryAfterMs(null), null);
  assert.equal(parseRetryAfterMs(undefined), null);
  assert.equal(parseRetryAfterMs(""), null);
  assert.equal(parseRetryAfterMs("   "), null);
  assert.equal(parseRetryAfterMs("abc"), null);
  assert.equal(parseRetryAfterMs("-5"), null);
  assert.equal(parseRetryAfterMs("Wed, 99 Xxx 2026 99:99:99 GMT"), null);
});

test("parseRetryAfterMs 对超大值 clamp 到 MAX_RETRY_AFTER_MS", () => {
  assert.equal(parseRetryAfterMs("120"), MAX_RETRY_AFTER_MS);
  assert.equal(parseRetryAfterMs("999999"), MAX_RETRY_AFTER_MS);
  const nowMs = Date.parse("2026-12-26T00:00:00Z");
  assert.equal(parseRetryAfterMs("Mon, 28 Dec 2026 00:00:00 GMT", nowMs), MAX_RETRY_AFTER_MS);
});

test("isRetryableStatus 只重试 408 / 429 / 5xx，其余 4xx 不重试", () => {
  assert.equal(isRetryableStatus(408), true);
  assert.equal(isRetryableStatus(429), true);
  assert.equal(isRetryableStatus(500), true);
  assert.equal(isRetryableStatus(502), true);
  assert.equal(isRetryableStatus(503), true);
  assert.equal(isRetryableStatus(504), true);
  assert.equal(isRetryableStatus(400), false);
  assert.equal(isRetryableStatus(401), false);
  assert.equal(isRetryableStatus(403), false);
  assert.equal(isRetryableStatus(404), false);
  assert.equal(isRetryableStatus(399), false);
});

test("computeRetryDelayMs 优先使用合法的 Retry-After（含 0）并受上限约束", () => {
  assert.equal(computeRetryDelayMs(1, 1_500), 1_500);
  assert.equal(computeRetryDelayMs(2, 0), 0);
  assert.equal(computeRetryDelayMs(1, 60_000), MAX_RETRY_AFTER_MS);
  const negativeRetryAfterDelay = computeRetryDelayMs(1, -1);
  assert.ok(negativeRetryAfterDelay >= RETRY_BASE_DELAY_MS);
  assert.ok(negativeRetryAfterDelay <= RETRY_BASE_DELAY_MS + RETRY_JITTER_MS);
});

test("computeRetryDelayMs 无 Retry-After 时按 attempt 线性递增并落在 [base*attempt, base*attempt+jitter]", () => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const lowerBound = RETRY_BASE_DELAY_MS * attempt;
    const upperBound = lowerBound + RETRY_JITTER_MS;
    for (let sample = 0; sample < 50; sample++) {
      const waitMs = computeRetryDelayMs(attempt, null);
      assert.ok(waitMs >= lowerBound, `attempt ${attempt}: ${waitMs} 应 >= ${lowerBound}`);
      assert.ok(waitMs <= upperBound, `attempt ${attempt}: ${waitMs} 应 <= ${upperBound}`);
      assert.ok(waitMs <= MAX_RETRY_AFTER_MS);
    }
  }
  assert.ok(computeRetryDelayMs(0, null) >= RETRY_BASE_DELAY_MS);
});

test("HttpError 携带 status / url / retryAfterMs，retryAfterMs 可省略", () => {
  const withRetryAfter = new HttpError(429, "https://example.com/feed", 3_000);
  assert.equal(withRetryAfter.status, 429);
  assert.equal(withRetryAfter.url, "https://example.com/feed");
  assert.equal(withRetryAfter.retryAfterMs, 3_000);
  assert.equal(withRetryAfter.name, "HttpError");
  assert.match(withRetryAfter.message, /HTTP 429 for https:\/\/example\.com\/feed/);

  const withoutRetryAfter = new HttpError(403, "https://example.com/feed");
  assert.equal(withoutRetryAfter.retryAfterMs, null);
  assert.ok(withoutRetryAfter instanceof Error);
});
