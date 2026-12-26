import test from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractExternalLink, resolveAlphaxivUrl } from "../scripts/lib/sources.ts";
import { applyItemFilter, compileFilter, keywordToRegExp } from "../scripts/lib/filter.ts";
import { loadSourcesFile, validateSourcesFile } from "../scripts/lib/config.ts";
import { OFFICIAL_VENDOR_BY_SOURCE } from "../src/lib/focus-cluster.ts";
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

function makeMinimalSourcesFile(site?: string): Record<string, unknown> {
  const source: Record<string, unknown> = {
    id: "example-source",
    label: "Example Source",
    group: "ai-news",
    type: "rss",
    url: "https://example.com/feed.xml",
    enabled: true,
  };
  if (site !== undefined) source.site = site;
  return {
    sources: [source],
    daily: {
      outputDir: "docs/daily",
      topPerGroup: 10,
      aiSummary: { enabled: true },
    },
  };
}

test("validateSourcesFile：缺少 site 报错且错误信息包含字段路径", () => {
  assert.throws(
    () => validateSourcesFile(makeMinimalSourcesFile()),
    /sources\.example-source\.site 必须是合法的 http\(s\) URL/,
  );
});

test("validateSourcesFile：site 非 http(s) URL 报错", () => {
  for (const invalidSite of ["example.com", "ftp://example.com/", "javascript:alert(1)", ""]) {
    assert.throws(
      () => validateSourcesFile(makeMinimalSourcesFile(invalidSite)),
      /sources\.example-source\.site 必须是合法的 http\(s\) URL/,
    );
  }
});

test("validateSourcesFile：带合法 site 的最小完整样例通过", () => {
  assert.doesNotThrow(() => validateSourcesFile(makeMinimalSourcesFile("https://example.com/")));
});

test("loadSourcesFile：真实 sources.yaml 通过校验且每个源都有合法 http(s) site", () => {
  const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const sourcesFile = loadSourcesFile(join(projectRoot, "sources.yaml"));
  assert.equal(sourcesFile.sources.length, 64);
  for (const source of sourcesFile.sources) {
    const parsedSite = new URL(source.site);
    assert.ok(parsedSite.protocol === "http:" || parsedSite.protocol === "https:", `${source.id} site 非 http(s)`);
  }
});

test("OFFICIAL_VENDOR_BY_SOURCE 与 sources.yaml 的启用 official 源一一对应（不漂移）", () => {
  const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const sourcesFile = loadSourcesFile(join(projectRoot, "sources.yaml"));
  const enabledOfficialIds = sourcesFile.sources
    .filter((source) => source.group === "official" && source.enabled !== false)
    .map((source) => source.id)
    .sort();
  assert.deepEqual(
    Object.keys(OFFICIAL_VENDOR_BY_SOURCE).sort(),
    enabledOfficialIds,
    "厂商归一表应与 sources.yaml 中启用（enabled 非 false）的 official 源完全一致",
  );
  // 每个厂商归一值都是非空小写标识
  for (const [sourceId, vendor] of Object.entries(OFFICIAL_VENDOR_BY_SOURCE)) {
    assert.ok(vendor !== "" && vendor === vendor.toLowerCase(), `${sourceId} 的厂商值应是小写非空标识`);
  }
  // 禁用源不应再出现在表里（如 x-openai / weibo-moonshot / bili-moonshot）
  for (const sourceId of ["x-openai", "weibo-moonshot", "bili-moonshot"]) {
    assert.equal(OFFICIAL_VENDOR_BY_SOURCE[sourceId], undefined);
  }
});
