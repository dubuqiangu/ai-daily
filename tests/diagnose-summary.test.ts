import test from "node:test";
import assert from "node:assert/strict";
import { buildMarkdownSummary } from "../scripts/diagnose.mjs";

function makeReport(overrides = {}) {
  return {
    generatedAt: "2026-12-20T03:00:00.000Z",
    dataStamp: "2026-12-20",
    dailyMdRelative: "docs/daily/2026-12-20.md",
    dailyMdExists: true,
    itemsCount: 4,
    sourcesCount: 2,
    statusCounts: { ok: 1, stale: 0, fail: 1 },
    urlCounts: { empty: 0, invalid: 0, "non-http": 0, ok: 4 },
    heatNullCount: 1,
    heatScoreNonNullCount: 3,
    matchedCount: 1,
    feedSummaryCount: 3,
    aiSummaryCount: 1,
    groupStats: {
      "ai-news": { total: 2, withHeat: 1, withHeatScore: 2 },
      github: { total: 2, withHeat: 2, withHeatScore: 1 },
    },
    sourceEntries: [
      { id: "hacker-news", status: "ok", itemCount: 3, error: null },
      { id: "broken-source", status: "fail", itemCount: 0, error: "HTTP 503\nretry | later" },
    ],
    warnings: [],
    ...overrides,
  };
}

test("buildMarkdownSummary 输出标题、总览计数、源状态与分组表格", () => {
  const markdown = buildMarkdownSummary(makeReport());

  assert.ok(markdown.startsWith("## ai-daily 数据健康摘要\n"));
  assert.ok(markdown.includes("- generatedAt: `2026-12-20T03:00:00.000Z`"));
  assert.ok(markdown.includes("- 总条目: 4"));
  assert.ok(markdown.includes("- 源数量: 2（ok=1 / stale=0 / fail=1）"));
  assert.ok(markdown.includes("- 每日 MD（数据日期 Asia/Shanghai 2026-12-20）: `docs/daily/2026-12-20.md` 存在"));
  assert.ok(markdown.includes("- 无 URL 条目: 0"));
  assert.ok(markdown.includes("- 非法或非 http(s) URL 条目: 0（解析失败=0，非 http=0）"));
  assert.ok(markdown.includes("- 热度覆盖: heat 非空 3/4（75%）；heatScore 非空 3/4"));
  assert.ok(markdown.includes("- 跨源合并条目（matchedSources 非空）: 1"));
  assert.ok(markdown.includes("- 摘要来源: feed=3 / ai=1"));
  assert.ok(markdown.includes("### 源状态"));
  assert.ok(markdown.includes("| 源 | 状态 | 条目数 | 说明 |"));
  assert.ok(markdown.includes("| hacker-news | ok | 3 | - |"));
  assert.ok(markdown.includes("### 分组条目"));
  assert.ok(markdown.includes("| 分组 | 总条目 | 有 heat | 有 heatScore |"));
  assert.ok(markdown.includes("| ai-news | 2 | 1 | 2 |"));
  assert.ok(markdown.includes("| github | 2 | 2 | 1 |"));
});

test("buildMarkdownSummary 转义表格里的 | 与换行，并把超长 error 截断为 120 字加省略号", () => {
  const longError = `开头\n${"e".repeat(200)} | 尾部`;
  const markdown = buildMarkdownSummary(
    makeReport({
      sourceEntries: [
        { id: "pipe-source", status: "fail", itemCount: 0, error: "line one\nline two | extra" },
        { id: "long-source", status: "stale", itemCount: 2, error: longError },
      ],
    }),
  );

  assert.ok(markdown.includes("| pipe-source | fail | 0 | line one line two \\| extra |"));
  // 截断后原始长文本不再完整出现，且 note 以省略号结尾
  const longRow = markdown.split("\n").find((line) => line.startsWith("| long-source | stale | 2 |"));
  assert.ok(longRow);
  assert.ok(longRow.endsWith("… |"));
  assert.ok(longRow.includes("\\|") === false);
  assert.equal(markdown.includes("e".repeat(120)), false);
});

test("buildMarkdownSummary warnings 为空时显示「无告警」，非空时逐条输出并压平换行", () => {
  const noWarnings = buildMarkdownSummary(makeReport({ warnings: [] }));
  assert.ok(noWarnings.includes("### 告警"));
  assert.ok(noWarnings.includes("\n无告警\n"));

  const withWarnings = buildMarkdownSummary(
    makeReport({
      warnings: ["源 broken-source 状态为 fail：HTTP 503", "第二条\n带换行的告警"],
    }),
  );
  assert.equal(withWarnings.includes("无告警"), false);
  assert.ok(withWarnings.includes("- 源 broken-source 状态为 fail：HTTP 503"));
  assert.ok(withWarnings.includes("- 第二条 带换行的告警"));
  assert.equal(withWarnings.includes("第二条\n带换行"), false);
});

test("buildMarkdownSummary 处理缺失 generatedAt、缺失每日 MD 与 0 条目（不出现 NaN）", () => {
  const markdown = buildMarkdownSummary(
    makeReport({
      generatedAt: null,
      dailyMdExists: false,
      itemsCount: 0,
      sourcesCount: 0,
      statusCounts: { ok: 0, stale: 0, fail: 0 },
      heatNullCount: 0,
      heatScoreNonNullCount: 0,
      groupStats: {},
      sourceEntries: [],
      warnings: ["数据日期对应的每日 MD 不存在：docs/daily/2026-12-20.md"],
    }),
  );

  assert.ok(markdown.includes("- generatedAt: `(缺失)`"));
  assert.ok(markdown.includes("`docs/daily/2026-12-20.md` 缺失"));
  assert.ok(markdown.includes("- 热度覆盖: heat 非空 0/0（0%）；heatScore 非空 0/0"));
  assert.equal(markdown.includes("NaN"), false);
  assert.ok(markdown.includes("- 数据日期对应的每日 MD 不存在：docs/daily/2026-12-20.md"));
});
