import test from "node:test";
import assert from "node:assert/strict";
import { extractExternalLink, resolveAlphaxivUrl } from "../scripts/lib/sources.ts";
import { applyItemFilter, compileFilter, keywordToRegExp } from "../scripts/lib/filter.ts";
import type { FeedItem } from "../scripts/lib/types.ts";

function makeItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: "item-id",
    title: "Title",
    url: "https://example.com/article",
    sourceId: "source-a",
    group: "ai-news",
    heat: null,
    heatLabel: null,
    publishedAt: null,
    summary: null,
    ...overrides,
  };
}

test("resolveAlphaxivUrl：纯 arXiv id 指向 arxiv.org", () => {
  assert.equal(resolveAlphaxivUrl("2612.29330"), "https://arxiv.org/abs/2612.29330");
  assert.equal(resolveAlphaxivUrl("2612.29330v2"), "https://arxiv.org/abs/2612.29330v2");
});

test("resolveAlphaxivUrl：带 slug 的 source_id 指向 alphaxiv 页面", () => {
  assert.equal(
    resolveAlphaxivUrl("2612.meshfree-optimization-based-solvers"),
    "https://www.alphaxiv.org/abs/2612.meshfree-optimization-based-solvers",
  );
});

test("extractExternalLink：跳过自站（含子域名），伪装后缀域名不被当自站", () => {
  const selfOnlyHtml =
    '<a href="https://www.techmeme.com/item1">self</a>' +
    '<A HREF="https://techmeme.com/item2">self</A>' +
    '<a href="https://m.techmeme.com/item3">self</a>';
  assert.equal(extractExternalLink(selfOnlyHtml, "techmeme.com"), null);

  const withFakeAndReal =
    '<a href="https://www.techmeme.com/self">self</a>' +
    '<A HREF="https://real.example.com/story">external</A>';
  assert.equal(extractExternalLink(withFakeAndReal, "techmeme.com"), "https://real.example.com/story");

  // eviltechmeme.com 不是 techmeme.com 的子域，按外链处理（不会被误判成自站）
  assert.equal(
    extractExternalLink('<a href="https://eviltechmeme.com/fake">fake</a>', "techmeme.com"),
    "https://eviltechmeme.com/fake",
  );
});

test("关键词词边界：AI 不误匹配 mail/wait，但命中 AI/OpenAI 标题", () => {
  const matcher = keywordToRegExp("AI");
  assert.equal(matcher.test("AI chips are here"), true);
  assert.equal(matcher.test("An AI-powered agent"), true);
  assert.equal(matcher.test("mail delivery wait"), false);
  const chineseMatcher = keywordToRegExp("大模型");
  assert.equal(chineseMatcher.test("开源大模型新进展"), true);
});

test("applyItemFilter：maxAgeDays 只过滤有过期时间的条目，无日期条目默认保留", () => {
  const nowMs = Date.parse("2026-12-19T00:00:00Z");
  const filtered = applyItemFilter(
    [
      makeItem({ id: "fresh", publishedAt: "2026-12-18T00:00:00Z" }),
      makeItem({ id: "too-old", publishedAt: "2026-12-01T00:00:00Z" }),
      makeItem({ id: "undated", publishedAt: null }),
    ],
    { maxAgeDays: 7 },
    nowMs,
  );
  assert.deepEqual(filtered.map((item) => item.id), ["fresh", "undated"]);
});

test("applyItemFilter：skipUndated 与 includeKeywords/excludeKeywords 组合", () => {
  const items = [
    makeItem({ id: "ai-match", title: "New LLM released", publishedAt: "2026-12-18T00:00:00Z" }),
    makeItem({ id: "undated", title: "LLM board", publishedAt: null }),
    makeItem({ id: "feed-match", title: "Daily digest", summary: "OpenAI GPT news", publishedAt: "2026-12-18T00:00:00Z" }),
    makeItem({ id: "excluded", title: "LLM giveaway", summary: "sponsored", publishedAt: "2026-12-18T00:00:00Z" }),
  ];
  const filterConfig = {
    skipUndated: true,
    includeKeywords: ["LLM", "OpenAI"],
    excludeKeywords: ["sponsored"],
  };
  assert.ok(compileFilter(filterConfig));
  const nowMs = Date.parse("2026-12-19T00:00:00Z");
  const kept = applyItemFilter(items, filterConfig, nowMs);
  assert.deepEqual(kept.map((item) => item.id), ["ai-match", "feed-match"]);
});
