import test from "node:test";
import assert from "node:assert/strict";
import {
  FETCH_CRON_MINUTE,
  FETCH_CRON_STEP_HOURS,
  FETCH_SETTLE_MS,
  nextRefreshWindowAt,
} from "../src/lib/refresh-schedule.ts";

test("refresh-schedule 常量：cron 分钟 7、间隔 2 小时、结算估算 5 分钟", () => {
  assert.equal(FETCH_CRON_MINUTE, 7);
  assert.equal(FETCH_CRON_STEP_HOURS, 2);
  assert.equal(FETCH_SETTLE_MS, 5 * 60 * 1000);
});

test("nextRefreshWindowAt：偶数小时窗口内返回当小时 :12", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T14:10:00Z"))).toISOString(),
    "2026-12-26T14:12:00.000Z",
  );
});

test("nextRefreshWindowAt：恰好等于窗口时刻时返回下一个偶数小时窗口", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T14:12:00Z"))).toISOString(),
    "2026-12-26T16:12:00.000Z",
  );
});

test("nextRefreshWindowAt：奇数小时返回下一个偶数小时窗口", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T13:00:00Z"))).toISOString(),
    "2026-12-26T14:12:00.000Z",
  );
});

test("nextRefreshWindowAt：跨 UTC 日界（23:50Z → 次日 00:12Z）", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T23:50:00Z"))).toISOString(),
    "2026-12-27T00:12:00.000Z",
  );
});

test("nextRefreshWindowAt：UTC 午夜整点返回当天 00:12", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T00:00:00Z"))).toISOString(),
    "2026-12-26T00:12:00.000Z",
  );
});

test("nextRefreshWindowAt：真实数据时刻 2026-12-26T04:58:52Z 返回 06:12Z", () => {
  assert.equal(
    new Date(nextRefreshWindowAt(Date.parse("2026-12-26T04:58:52Z"))).toISOString(),
    "2026-12-26T06:12:00.000Z",
  );
});

test("nextRefreshWindowAt：返回值始终严格大于入参，且是 UTC 偶数小时的第 12 分钟整", () => {
  const samples = [
    "2026-12-26T00:00:00Z",
    "2026-12-26T00:11:59.999Z",
    "2026-12-26T00:12:00Z",
    "2026-12-26T01:30:00Z",
    "2026-12-26T13:59:59Z",
    "2026-12-26T14:12:00.001Z",
    "2026-12-26T22:00:00Z",
    "2026-12-26T23:59:59.999Z",
    "2026-12-27T04:58:52Z",
  ];
  for (const sample of samples) {
    const nowMs = Date.parse(sample);
    const nextMs = nextRefreshWindowAt(nowMs);
    assert.ok(nextMs > nowMs, `${sample} → 应严格大于入参`);
    const nextDate = new Date(nextMs);
    assert.equal(nextDate.getUTCMinutes(), 12, `${sample} → 分钟应为 12`);
    assert.equal(nextDate.getUTCSeconds(), 0, `${sample} → 秒应为 0`);
    assert.equal(nextDate.getUTCMilliseconds(), 0, `${sample} → 毫秒应为 0`);
    assert.equal(nextDate.getUTCHours() % 2, 0, `${sample} → 应为偶数 UTC 小时`);
  }
});
