import test from "node:test";
import assert from "node:assert/strict";
import {
  SEARCH_GROUP_CHIPS,
  SEARCH_SUMMARY_MAX_LENGTH,
  buildSearchIndex,
  compareByRank,
  isSearchGroupFilter,
  matchSearchItem,
  relevanceScore,
  searchEntries,
  tokenizeQuery,
  type SearchEntry,
} from "../src/lib/search.ts";
import type { FeedData } from "../src/lib/types.ts";

function makeEntry(overrides: Partial<SearchEntry> = {}): SearchEntry {
  return {
    id: "entry-a",
    title: "Example title",
    url: "https://example.com/a",
    sourceId: "source-a",
    sourceLabel: "Example Source",
    group: "ai-news",
    publishedAt: "2026-12-19T00:00:00Z",
    ...overrides,
  };
}

test("tokenizeQuery 小写、按空白拆分、去重；空查询返回空数组", () => {
  assert.deepEqual(tokenizeQuery("  OpenAI   openai\tAI\nAgent "), ["openai", "ai", "agent"]);
  assert.deepEqual(tokenizeQuery(""), []);
  assert.deepEqual(tokenizeQuery("   \t\n "), []);
  assert.deepEqual(tokenizeQuery("开源 论文 开源"), ["开源", "论文"]);
});

test("ASCII 整词匹配：ai 不命中 OpenAI，openai 命中 OpenAI 与 OpenAI-compatible", () => {
  const openAiTitle = makeEntry({ title: "OpenAI releases new model" });
  assert.equal(matchSearchItem(openAiTitle, tokenizeQuery("ai")), false);
  assert.equal(matchSearchItem(openAiTitle, tokenizeQuery("openai")), true);

  const compatible = makeEntry({ title: "OpenAI-compatible SDK" });
  assert.equal(matchSearchItem(compatible, tokenizeQuery("openai")), true);

  const joined = makeEntry({ title: "openaicom wrapper" });
  assert.equal(matchSearchItem(joined, tokenizeQuery("openai")), false);

  const aiChips = makeEntry({ title: "AI chips are here" });
  assert.equal(matchSearchItem(aiChips, tokenizeQuery("ai")), true);
});

test("CJK 按子串匹配：开源命中开源模型，论文命中顶会论文", () => {
  const entry = makeEntry({ title: "开源模型新进展", summary: "顶会论文解读" });
  assert.equal(matchSearchItem(entry, tokenizeQuery("开源")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("论文")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("模型")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("闭源")), false);
});

test("多词 AND：每个词都要命中标题、摘要或来源名之一", () => {
  const entry = makeEntry({
    title: "OpenAI 发布开源模型",
    summary: "支持本地部署",
    sourceLabel: "Hacker News",
  });
  assert.equal(matchSearchItem(entry, tokenizeQuery("openai 开源")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("openai hacker")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("openai 论文")), false);
  assert.equal(matchSearchItem(entry, tokenizeQuery("openai 开源 本地")), true);
});

test("匹配大小写不敏感且归一化多余空白", () => {
  const entry = makeEntry({
    title: "  OpenAI\tAgents\nRoundup ",
    summary: "  多   空格   ",
    sourceLabel: "Example   Source",
  });
  assert.equal(matchSearchItem(entry, tokenizeQuery("OPENAI agents")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("多 空格")), true);
  assert.equal(matchSearchItem(entry, tokenizeQuery("example source")), true);
  assert.equal(matchSearchItem(entry, []), true);
});

test("relevanceScore 权重：标题 3 > 摘要 2 > 来源 1，多词累加；空词表为 0", () => {
  const tokens = tokenizeQuery("agent");
  const all = makeEntry({ title: "Agent", summary: "Agent", sourceLabel: "Agent" });
  const titleOnly = makeEntry({ title: "Agent", summary: "其他", sourceLabel: "其他" });
  const summaryOnly = makeEntry({ title: "其他", summary: "Agent", sourceLabel: "其他" });
  const sourceOnly = makeEntry({ title: "其他", summary: "其他", sourceLabel: "Agent" });
  const titleAndSummary = makeEntry({ title: "Agent", summary: "Agent", sourceLabel: "其他" });

  assert.equal(relevanceScore(all, tokens), 6);
  assert.equal(relevanceScore(titleOnly, tokens), 3);
  assert.equal(relevanceScore(summaryOnly, tokens), 2);
  assert.equal(relevanceScore(sourceOnly, tokens), 1);
  assert.equal(relevanceScore(titleAndSummary, tokens), 5);
  assert.equal(relevanceScore(all, []), 0);

  const twoTokens = makeEntry({ title: "Agent 开源", summary: "其他", sourceLabel: "来源" });
  assert.equal(relevanceScore(twoTokens, tokenizeQuery("agent 开源")), 6);
});

test("searchEntries 排序：标题命中 > 摘要命中 > 来源命中，同分按 compareByRank", () => {
  const entries = [
    makeEntry({ id: "source-hit", title: "无关标题", summary: "无关摘要", sourceLabel: "OpenAI Blog", heatScore: 100 }),
    makeEntry({ id: "summary-hit", title: "无关标题", summary: "关于 OpenAI 的摘要", sourceLabel: "来源", heatScore: 100 }),
    makeEntry({ id: "title-low", title: "OpenAI 更新", sourceLabel: "来源", heatScore: 50 }),
    makeEntry({ id: "title-high", title: "OpenAI 发布", sourceLabel: "来源", heatScore: 90 }),
    makeEntry({ id: "title-no-score", title: "OpenAI 观察", sourceLabel: "来源" }),
  ];
  const results = searchEntries(entries, "openai");
  assert.deepEqual(
    results.map((entry) => entry.id),
    ["title-high", "title-low", "title-no-score", "summary-hit", "source-hit"],
  );
});

test("searchEntries 分组筛选只返回该组条目，空查询与关键词查询都生效", () => {
  const entries = [
    makeEntry({ id: "github-one", group: "github", title: "OpenAI open source repo", heatScore: 90 }),
    makeEntry({ id: "news-one", group: "ai-news", title: "OpenAI news", heatScore: 80 }),
    makeEntry({ id: "papers-one", group: "papers", title: "OpenAI paper", heatScore: 70 }),
  ];
  assert.deepEqual(
    searchEntries(entries, "", "github").map((entry) => entry.id),
    ["github-one"],
  );
  assert.deepEqual(
    searchEntries(entries, "openai", "papers").map((entry) => entry.id),
    ["papers-one"],
  );
  assert.deepEqual(
    searchEntries(entries, "openai", "all").map((entry) => entry.id),
    ["github-one", "news-one", "papers-one"],
  );
  assert.deepEqual(searchEntries(entries, "not-found"), []);
});

test("searchEntries 空查询按 compareByRank 返回全部且不修改入参", () => {
  const entries = [
    makeEntry({ id: "no-score", title: "A", heatScore: undefined }),
    makeEntry({ id: "score-60", title: "B", heatScore: 60 }),
    makeEntry({ id: "score-90", title: "C", heatScore: 90 }),
  ];
  const originalOrder = entries.map((entry) => entry.id);
  const results = searchEntries(entries, "   ", "all");

  assert.deepEqual(results.map((entry) => entry.id), ["score-90", "score-60", "no-score"]);
  assert.deepEqual(entries.map((entry) => entry.id), originalOrder);
  assert.notEqual(results, entries);
});

test("compareByRank：heatScore 降序 → publishedAt 降序 → id 升序，无分/无时间靠后", () => {
  const sorted = [
    makeEntry({ id: "no-score-newer", heatScore: undefined, publishedAt: "2026-12-19T00:00:00Z" }),
    makeEntry({ id: "score-70", heatScore: 70, publishedAt: "2026-12-17T00:00:00Z" }),
    makeEntry({ id: "score-100-old", heatScore: 100, publishedAt: "2026-12-16T00:00:00Z" }),
    makeEntry({ id: "score-100-new", heatScore: 100, publishedAt: "2026-12-18T00:00:00Z" }),
    makeEntry({ id: "no-score-older", heatScore: undefined, publishedAt: "2026-12-15T00:00:00Z" }),
    makeEntry({ id: "no-time", heatScore: 70, publishedAt: null }),
  ].sort(compareByRank);

  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ["score-100-new", "score-100-old", "score-70", "no-time", "no-score-newer", "no-score-older"],
  );
});

test("buildSearchIndex 精简字段：摘要截断 200、省略空字段、回填来源 label", () => {
  const longSummary = "长".repeat(SEARCH_SUMMARY_MAX_LENGTH + 50);
  const feed: FeedData = {
    generatedAt: "2026-12-20T03:00:00.000Z",
    sources: [
      {
        id: "source-a",
        label: "Example Source",
        group: "ai-news",
        enabled: true,
        ok: true,
        itemCount: 2,
      },
      {
        id: "cumulative-source",
        label: "Cumulative Source",
        group: "papers",
        enabled: true,
        ok: true,
        itemCount: 1,
        heatMode: "cumulative",
      },
    ],
    items: [
      {
        id: "entry-a",
        title: "OpenAI 发布开源模型",
        url: "https://example.com/a",
        sourceId: "source-a",
        group: "ai-news",
        summary: longSummary,
        summarySource: "ai",
        heatLabel: "  +10 stars  ",
        heat: 10,
        heatScore: 100,
        matchedSources: ["source-b", ""],
        publishedAt: "2026-12-19T12:00:00Z",
      },
      {
        id: "entry-b",
        title: "累计指标条目",
        url: "https://example.com/b",
        sourceId: "cumulative-source",
        group: "papers",
        summary: "   ",
        heat: 10805,
        heatLabel: null,
        publishedAt: null,
      },
      {
        id: "entry-c",
        title: "未知来源条目",
        url: "https://example.com/c",
        sourceId: "missing-source",
        group: "cn",
        publishedAt: "2026-12-18T00:00:00Z",
        heat: 5,
      },
    ],
  };

  const index = buildSearchIndex(feed);
  assert.equal(index.generatedAt, feed.generatedAt);
  assert.equal(index.total, 3);
  assert.equal(index.entries.length, 3);

  const first = index.entries[0];
  assert.equal(first.sourceLabel, "Example Source");
  assert.equal(first.summarySource, "ai");
  assert.equal(first.heatLabel, "+10 stars");
  assert.equal(first.heat, undefined);
  assert.equal(first.heatScore, 100);
  assert.deepEqual(first.matchedSources, ["source-b"]);
  assert.equal(Array.from(first.summary ?? "").length, SEARCH_SUMMARY_MAX_LENGTH);
  assert.ok(first.summary?.endsWith("…"));
  assert.equal(first.publishedAt, "2026-12-19T12:00:00Z");

  const cumulative = index.entries[1];
  assert.equal(cumulative.sourceLabel, "Cumulative Source");
  assert.equal(cumulative.heatMode, "cumulative");
  assert.equal(cumulative.heat, 10805);
  assert.equal(cumulative.heatLabel, undefined);
  assert.equal(cumulative.heatScore, undefined);
  assert.equal(cumulative.publishedAt, null);
  assert.equal(Object.hasOwn(cumulative, "summary"), false);
  assert.equal(Object.hasOwn(cumulative, "summarySource"), false);
  assert.equal(Object.hasOwn(cumulative, "matchedSources"), false);

  const unknownSource = index.entries[2];
  assert.equal(unknownSource.sourceLabel, "missing-source");
  assert.equal(unknownSource.heat, 5);
  assert.equal(Object.hasOwn(unknownSource, "heatLabel"), false);
  assert.equal(Object.hasOwn(unknownSource, "summary"), false);
});

test("SEARCH_GROUP_CHIPS 与 TopBoard 分组同名同序，isSearchGroupFilter 只接受已知分组", () => {
  assert.deepEqual(
    SEARCH_GROUP_CHIPS.map((chip) => chip.id),
    ["all", "github", "ai-news", "official", "papers", "newsletter", "cn"],
  );
  assert.deepEqual(
    SEARCH_GROUP_CHIPS.map((chip) => chip.label),
    ["全部", "GitHub", "新闻", "官方", "论文", "Newsletter", "中文"],
  );
  assert.equal(isSearchGroupFilter("all"), true);
  assert.equal(isSearchGroupFilter("github"), true);
  assert.equal(isSearchGroupFilter("cn"), true);
  assert.equal(isSearchGroupFilter("unknown"), false);
  assert.equal(isSearchGroupFilter(""), false);
  assert.equal(isSearchGroupFilter(null), false);
  assert.equal(isSearchGroupFilter(undefined), false);
});

test("tokenMatcherCache 超过容量上限后清空重来，匹配结果不变", () => {
  const entry = makeEntry({
    id: "cache-entry",
    title: "OpenAI releases a new model",
    sourceLabel: "Example Source",
    summary: "研究摘要",
  });

  // 600 个不同词依次匹配（超过 500 上限，触发缓存清空）
  for (let index = 0; index < 600; index += 1) {
    assert.equal(matchSearchItem(entry, [`token${index}`]), false);
  }
  // 清空后既有匹配语义不变：整词匹配 / CJK 子串 / 多词 AND
  assert.equal(matchSearchItem(entry, ["openai"]), true);
  assert.equal(matchSearchItem(entry, ["openaicom"]), false);
  assert.equal(matchSearchItem(entry, ["ai"]), false); // "ai" 不命中 OpenAI
  assert.equal(matchSearchItem(entry, ["摘要"]), true);
  assert.equal(matchSearchItem(entry, ["openai", "model"]), true);
  assert.equal(matchSearchItem(entry, ["openai", "missing"]), false);

  // searchEntries 走同一缓存：先灌满再查询仍返回正确结果
  const manyTokens = Array.from({ length: 600 }, (_, index) => `flood${index}`).join(" ");
  assert.deepEqual(searchEntries([entry], manyTokens), []);
  assert.deepEqual(
    searchEntries([entry], "openai").map((item) => item.id),
    ["cache-entry"],
  );
});
