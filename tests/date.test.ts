import test from "node:test";
import assert from "node:assert/strict";
import { dateStampShanghai, formatShanghaiDateTime } from "../scripts/lib/date.ts";

test("dateStampShanghai 跨 UTC 日界：UTC 16:30 已是上海次日", () => {
  assert.equal(dateStampShanghai(new Date("2026-12-19T16:30:00Z")), "2026-12-20");
});

test("dateStampShanghai UTC 15:59:59 仍是上海当天", () => {
  assert.equal(dateStampShanghai(new Date("2026-12-19T15:59:59Z")), "2026-12-19");
});

test("formatShanghaiDateTime 输出 UTC+8 的 YYYY-MM-DD HH:mm", () => {
  assert.equal(formatShanghaiDateTime("2026-12-19T15:17:00Z"), "2026-12-19 23:17");
  assert.equal(formatShanghaiDateTime("2026-12-19T16:30:00Z"), "2026-12-20 00:30");
});

test("formatShanghaiDateTime 非法输入返回空字符串", () => {
  assert.equal(formatShanghaiDateTime("not-a-date"), "");
});
