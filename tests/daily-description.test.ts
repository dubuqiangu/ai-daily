import test from "node:test";
import assert from "node:assert/strict";
import { buildDailyDescription } from "../src/lib/daily-description.ts";
import type { DailyDocument } from "../src/lib/daily-document.ts";

const FALLBACK_DESCRIPTION = "AI 日报每日摘要：聚合多源热度总览与今日要点。";

function makeDocument(overrides: Partial<DailyDocument> = {}): DailyDocument {
  return {
    date: "2026-12-20",
    title: "AI 日报 · 2026-12-20",
    statsLine: "共 4 条，来自 2 个源",
    itemCount: null,
    sourceCount: null,
    generatedText: null,
    overview: null,
    highlights: [],
    sections: [],
    unknown: false,
    ...overrides,
  };
}

test("buildDailyDescription 无文档返回默认描述", () => {
  assert.equal(buildDailyDescription(null), FALLBACK_DESCRIPTION);
});

test("buildDailyDescription 今日概要优先：解码实体、压空白并截到 150 字", () => {
  const withOverview = buildDailyDescription(
    makeDocument({
      overview: "OpenAI &amp; Anthropic\n\n今日  发布新模型",
      itemCount: 4,
      sourceCount: 2,
    }),
  );
  assert.equal(withOverview, "OpenAI & Anthropic 今日 发布新模型");

  const longOverview = buildDailyDescription(makeDocument({ overview: "字".repeat(200) }));
  assert.equal(Array.from(longOverview).length, 150);
  assert.ok(longOverview.endsWith("…"));
});

test("buildDailyDescription 无概要时回退条目统计、统计行，最后回退默认描述", () => {
  const withCounts = buildDailyDescription(makeDocument({ itemCount: 12, sourceCount: 5 }));
  assert.equal(withCounts, "AI 日报 2026-12-20：共 12 条，来自 5 个源。");

  const withStatsLine = buildDailyDescription(makeDocument({ statsLine: "共 4 条，来自 2 个源" }));
  assert.equal(withStatsLine, "共 4 条，来自 2 个源");

  assert.equal(buildDailyDescription(makeDocument({ statsLine: null })), FALLBACK_DESCRIPTION);
  assert.equal(buildDailyDescription(makeDocument({ statsLine: "   " })), FALLBACK_DESCRIPTION);
  assert.equal(
    buildDailyDescription(makeDocument({ statsLine: "A &amp; B\n统计行" })),
    "A & B 统计行",
  );
});
