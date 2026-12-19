import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUrl, makeItemId } from "../scripts/lib/url.ts";
import { countSourceContributions, mergeDuplicateSources, prepareItems } from "../scripts/lib/dedupe.ts";
import { computeHeatScores } from "../scripts/lib/heat.ts";
import type { FeedItem } from "../scripts/lib/types.ts";

function makeFeedItem(overrides: Partial<FeedItem>): FeedItem {
  return {
    id: "placeholder",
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

test("normalizeUrl 去掉跟踪参数，保留业务参数", () => {
  const normalized = normalizeUrl(
    "https://example.com/post?utm_source=x&utm_medium=y&ref=hn&ref_src=tw&fbclid=1&gclid=2&mc_cid=3&mc_eid=4&id=42",
  );
  assert.equal(normalized, "https://example.com/post?id=42");
});

test("normalizeUrl host 小写并去掉末尾斜杠（根路径除外）", () => {
  assert.equal(normalizeUrl("https://EXAMPLE.COM/Path/"), "https://example.com/Path");
  assert.equal(normalizeUrl("https://example.com/"), "https://example.com/");
  assert.equal(normalizeUrl("https://example.com"), "https://example.com/");
});

test("normalizeUrl arXiv abs 去版本号并升级为 https", () => {
  assert.equal(normalizeUrl("http://arxiv.org/abs/2612.28817v3"), "https://arxiv.org/abs/2612.28817");
  assert.equal(normalizeUrl("https://www.arxiv.org/abs/2612.28817"), "https://arxiv.org/abs/2612.28817");
  assert.equal(normalizeUrl("https://arxiv.org/abs/2612.28817/"), "https://arxiv.org/abs/2612.28817");
});

test("normalizeUrl 不把非 arXiv 的 http 强制升级为 https", () => {
  assert.equal(normalizeUrl("http://example.com/a"), "http://example.com/a");
});

test("makeItemId 使用 sourceId + sha1(规范化 url) 前 8 位", () => {
  const first = makeItemId("tldr-ai", "https://example.com/a?utm_source=x");
  const second = makeItemId("tldr-ai", "https://example.com/a/");
  assert.match(first, /^tldr-ai-[0-9a-f]{8}$/);
  assert.equal(first, second);
});

test("prepareItems 丢弃非法 URL 并重算 id", () => {
  const items = prepareItems([
    makeFeedItem({ url: "javascript:alert(1)" }),
    makeFeedItem({ url: "https://example.com/a/", sourceId: "src-1" }),
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].url, "https://example.com/a");
  assert.equal(items[0].id, makeItemId("src-1", "https://example.com/a"));
});

test("跨源去重：有 heat 优先，被合并来源写入 matchedSources", () => {
  const merged = mergeDuplicateSources([
    makeFeedItem({ sourceId: "trendshift", url: "https://github.com/foo/bar/", heat: null, publishedAt: "2026-12-19T00:00:00Z" }),
    makeFeedItem({ sourceId: "hellogithub", url: "https://github.com/foo/bar?utm_source=x", heat: 100, publishedAt: "2026-12-18T00:00:00Z" }),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sourceId, "hellogithub");
  assert.deepEqual(merged[0].matchedSources, ["trendshift"]);
  assert.equal(merged[0].id, makeItemId("hellogithub", "https://github.com/foo/bar"));
});

test("跨源去重：都有 heat 取更高；都无 heat 取 publishedAt 较新者", () => {
  const heatMerge = mergeDuplicateSources([
    makeFeedItem({ sourceId: "hacker-news", url: "https://example.com/a", heat: 50 }),
    makeFeedItem({ sourceId: "techmeme", url: "https://example.com/a", heat: 500 }),
  ]);
  assert.equal(heatMerge[0].sourceId, "techmeme");
  assert.deepEqual(heatMerge[0].matchedSources, ["hacker-news"]);

  const dateMerge = mergeDuplicateSources([
    makeFeedItem({ sourceId: "techmeme", url: "https://example.com/b", publishedAt: "2026-12-18T00:00:00Z" }),
    makeFeedItem({ sourceId: "papers-cool", url: "https://example.com/b", publishedAt: "2026-12-19T00:00:00Z" }),
  ]);
  assert.equal(dateMerge[0].sourceId, "papers-cool");
  assert.deepEqual(dateMerge[0].matchedSources, ["techmeme"]);
});

test("跨源去重：三方合并后 matchedSources 去重且不含主 sourceId", () => {
  const merged = mergeDuplicateSources([
    makeFeedItem({ sourceId: "a", url: "https://example.com/c", heat: 10 }),
    makeFeedItem({ sourceId: "b", url: "https://example.com/c", heat: 20 }),
    makeFeedItem({ sourceId: "c", url: "https://example.com/c", heat: 5 }),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sourceId, "b");
  assert.deepEqual(merged[0].matchedSources, ["a", "c"]);
});

test("跨源去重：累计源与正常源同 URL 时正常源为主来源，累计源进 matchedSources", () => {
  const cumulative = new Set(["hellogithub"]);
  const merged = mergeDuplicateSources(
    [
      makeFeedItem({ sourceId: "hellogithub", url: "https://github.com/foo/bar", heat: 5993, heatLabel: "累计点击 5993" }),
      makeFeedItem({ sourceId: "github-trending", url: "https://github.com/foo/bar/", heat: 12, heatLabel: "+12 stars today", publishedAt: "2026-12-19T00:00:00Z" }),
    ],
    cumulative,
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sourceId, "github-trending");
  assert.deepEqual(merged[0].matchedSources, ["hellogithub"]);
  const scored = computeHeatScores(merged, cumulative);
  assert.equal(scored[0].heatScore, 100);

  // 仅累计源命中时保留 heat/heatLabel，heatScore 为 null
  const onlyCumulative = computeHeatScores(
    mergeDuplicateSources(
      [makeFeedItem({ sourceId: "hellogithub", url: "https://github.com/foo/bar", heat: 5993, heatLabel: "累计点击 5993" })],
      cumulative,
    ),
    cumulative,
  );
  assert.equal(onlyCumulative[0].heat, 5993);
  assert.equal(onlyCumulative[0].heatLabel, "累计点击 5993");
  assert.equal(onlyCumulative[0].heatScore, null);
});

test("跨源去重：累计源对累计源仍按原规则（heat 高者胜）", () => {
  const cumulative = new Set(["hellogithub", "semantic-scholar"]);
  const merged = mergeDuplicateSources(
    [
      makeFeedItem({ sourceId: "hellogithub", url: "https://example.com/x", heat: 10 }),
      makeFeedItem({ sourceId: "semantic-scholar", url: "https://example.com/x", heat: 500 }),
    ],
    cumulative,
  );
  assert.equal(merged[0].sourceId, "semantic-scholar");
  assert.deepEqual(merged[0].matchedSources, ["hellogithub"]);
  assert.equal(computeHeatScores(merged, cumulative)[0].heatScore, null);
});

test("countSourceContributions：主来源与 matchedSources 都计入贡献，被完全合并的来源不为 0", () => {
  const merged = mergeDuplicateSources([
    makeFeedItem({ sourceId: "papers-cool", url: "https://arxiv.org/abs/2612.28817" }),
    makeFeedItem({ sourceId: "arxiv", url: "https://arxiv.org/abs/2612.28817" }),
    makeFeedItem({ sourceId: "arxiv", url: "https://arxiv.org/abs/2612.28818" }),
    makeFeedItem({ sourceId: "hf-papers", url: "https://arxiv.org/abs/2612.28818", heat: 12 }),
  ]);
  const contributions = countSourceContributions(merged);
  assert.equal(contributions.get("arxiv"), 2);
  assert.equal(contributions.get("papers-cool"), 1);
  assert.equal(contributions.get("hf-papers"), 1);
  // 归属贡献数之和可以大于 items.length（同一条目被多来源计入）
  assert.ok([...contributions.values()].reduce((sum, count) => sum + count, 0) > merged.length);
});
