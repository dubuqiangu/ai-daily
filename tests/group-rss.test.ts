import test from "node:test";
import assert from "node:assert/strict";
import {
  GROUP_RSS_CHANNEL_SUFFIX,
  GROUP_RSS_DESCRIPTION_MAX_LENGTH,
  GROUP_RSS_MAX_ITEMS,
  buildGroupRssChannel,
  buildGroupRssItems,
  buildGroupRssXml,
} from "../src/lib/group-rss.ts";
import type { GroupMeta } from "../src/lib/groups.ts";
import type { FeedItem, GroupId, SourceInfo } from "../src/lib/types.ts";

const GENERATED_AT = "2026-12-26T03:00:00.000Z";

const GITHUB_GROUP: GroupMeta = {
  id: "github",
  label: "GitHub 热榜",
  shortLabel: "GitHub",
  description: "趋势仓库与社区热门项目",
  accent: "#9b8ec4",
};

function makeSource(id: string, label: string, group: GroupId = "github"): SourceInfo {
  return { id, label, group, enabled: true, ok: true, itemCount: 1 };
}

function makeItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: "item-a",
    title: "示例标题",
    url: "https://example.com/a",
    sourceId: "github-trending",
    group: "github",
    heat: null,
    heatScore: null,
    heatLabel: null,
    matchedSources: null,
    publishedAt: null,
    summary: null,
    summarySource: null,
    ...overrides,
  };
}

test("buildGroupRssItems 只取该分组条目", () => {
  const items = [
    makeItem({ id: "gh-1", group: "github", url: "https://example.com/gh-1" }),
    makeItem({ id: "news-1", group: "ai-news", url: "https://example.com/news-1" }),
    makeItem({ id: "gh-2", group: "github", url: "https://example.com/gh-2" }),
  ];
  const rssItems = buildGroupRssItems(items, [], "github", GENERATED_AT);
  assert.equal(rssItems.length, 2);
  assert.deepEqual(
    rssItems.map((item) => item.link),
    ["https://example.com/gh-1", "https://example.com/gh-2"],
  );
});

test("buildGroupRssItems 按 heatScore 降序 → publishedAt 降序 → id 排序", () => {
  const items = [
    // 无 heatScore：排在带分条目之后，按 publishedAt 降序
    makeItem({ id: "no-score-new", title: "no-score-new", heatScore: null, publishedAt: "2026-12-26T01:00:00Z" }),
    makeItem({ id: "no-score-old", title: "no-score-old", heatScore: null, publishedAt: "2026-12-20T01:00:00Z" }),
    // 同分时按 publishedAt 降序
    makeItem({ id: "score-80-newer", title: "score-80-newer", heatScore: 80, publishedAt: "2026-12-25T10:00:00Z" }),
    makeItem({ id: "score-80-older", title: "score-80-older", heatScore: 80, publishedAt: "2026-12-25T09:00:00Z" }),
    // 同分同时间时按 id 升序
    makeItem({ id: "score-90-b", title: "score-90-b", heatScore: 90, publishedAt: "2026-12-24T00:00:00Z" }),
    makeItem({ id: "score-90-a", title: "score-90-a", heatScore: 90, publishedAt: "2026-12-24T00:00:00Z" }),
  ];
  const orderedTitles = buildGroupRssItems(items, [], "github", GENERATED_AT).map((item) => item.title);
  assert.deepEqual(orderedTitles, [
    "score-90-a",
    "score-90-b",
    "score-80-newer",
    "score-80-older",
    "no-score-new",
    "no-score-old",
  ]);
});

test(`buildGroupRssItems 最多保留 ${GROUP_RSS_MAX_ITEMS} 条`, () => {
  const items = Array.from({ length: 40 }, (_, index) =>
    makeItem({
      id: `item-${String(index).padStart(2, "0")}`,
      url: `https://example.com/${index}`,
      heatScore: 100 - index,
    }),
  );
  const rssItems = buildGroupRssItems(items, [], "github", GENERATED_AT);
  assert.equal(rssItems.length, GROUP_RSS_MAX_ITEMS);
  assert.equal(rssItems[0].link, "https://example.com/0");
  assert.equal(rssItems.at(-1)?.link, `https://example.com/${GROUP_RSS_MAX_ITEMS - 1}`);
});

test("buildGroupRssItems 的 pubDate：合法 publishedAt 转 UTC，非法/缺失回退 generatedAt", () => {
  const items = [
    makeItem({ id: "valid", url: "https://example.com/valid", heatScore: 100, publishedAt: "2026-12-25T08:30:00+08:00" }),
    makeItem({ id: "bad", url: "https://example.com/bad", heatScore: 90, publishedAt: "not-a-date" }),
    makeItem({ id: "missing", url: "https://example.com/missing", heatScore: 80, publishedAt: null }),
  ];
  const rssItems = buildGroupRssItems(items, [], "github", GENERATED_AT);
  assert.equal(rssItems[0].pubDate, new Date("2026-12-25T08:30:00+08:00").toUTCString());
  assert.equal(rssItems[1].pubDate, new Date(GENERATED_AT).toUTCString());
  assert.equal(rssItems[2].pubDate, new Date(GENERATED_AT).toUTCString());

  // generatedAt 也非法时回退 Unix 纪元，不产生 Invalid Date
  const fallbackItems = buildGroupRssItems(
    [makeItem({ publishedAt: "bad-date" })],
    [],
    "github",
    "also-bad",
  );
  assert.equal(fallbackItems[0].pubDate, new Date(0).toUTCString());
});

test("buildGroupRssItems 的 description：来源前缀 + 去实体、压空白、截断到 300 字；无摘要只写来源", () => {
  const sources = [makeSource("github-trending", "GitHub Trending")];
  const longSummary = `A &amp; B   ${"很长".repeat(200)}`;
  const items = [
    makeItem({ id: "with-summary", url: "https://example.com/1", heatScore: 100, summary: "  Hello &amp; &lt;world&gt;\n\n  第二行  " }),
    makeItem({ id: "long-summary", url: "https://example.com/2", heatScore: 90, summary: longSummary }),
    makeItem({ id: "no-summary", url: "https://example.com/3", heatScore: 80, summary: null }),
    makeItem({ id: "blank-summary", url: "https://example.com/4", heatScore: 70, summary: "   " }),
    makeItem({ id: "unknown-source", url: "https://example.com/5", heatScore: 60, sourceId: "unknown-source", summary: "摘要" }),
  ];
  const rssItems = buildGroupRssItems(items, sources, "github", GENERATED_AT);

  assert.equal(rssItems[0].description, "来源：GitHub Trending。Hello & <world> 第二行");
  assert.ok(rssItems[1].description.startsWith("来源：GitHub Trending。A & B "));
  const longBody = rssItems[1].description.slice("来源：GitHub Trending。".length);
  assert.equal([...longBody].length, GROUP_RSS_DESCRIPTION_MAX_LENGTH);
  assert.ok(longBody.endsWith("…"));
  assert.equal(rssItems[2].description, "来源：GitHub Trending");
  assert.equal(rssItems[3].description, "来源：GitHub Trending");
  assert.equal(rssItems[4].description, "来源：unknown-source。摘要");
});

test("buildGroupRssItems 标题还原 HTML 实体并压缩空白；link 与 guid 均为原文地址", () => {
  const items = [
    makeItem({ title: "OpenAI &amp;  Agent\n  发布 &lt;新模型&gt;", url: "https://example.com/raw?a=1&b=2" }),
  ];
  const rssItems = buildGroupRssItems(items, [], "github", GENERATED_AT);
  assert.equal(rssItems[0].title, "OpenAI & Agent 发布 <新模型>");
  assert.equal(rssItems[0].link, "https://example.com/raw?a=1&b=2");
  assert.equal(rssItems[0].guid, "https://example.com/raw?a=1&b=2");
});

test("buildGroupRssChannel：标题、分组页链接、说明后缀、语言、lastBuildDate、selfUrl", () => {
  const channel = buildGroupRssChannel({
    group: GITHUB_GROUP,
    generatedAt: GENERATED_AT,
    origin: "https://example-user.github.io/ai-daily/",
    basePath: "/ai-daily/",
  });
  assert.equal(channel.title, "AI 日报 · GitHub 热榜");
  assert.equal(channel.link, "https://example-user.github.io/ai-daily/group/github/");
  assert.equal(channel.description, `趋势仓库与社区热门项目${GROUP_RSS_CHANNEL_SUFFIX}`);
  assert.ok(channel.description.includes("由 GitHub Actions 定时抓取（可能延迟）"));
  assert.equal(channel.language, "zh-CN");
  assert.equal(channel.lastBuildDate, new Date(GENERATED_AT).toUTCString());
  assert.equal(channel.selfUrl, "https://example-user.github.io/ai-daily/group/github/rss.xml");
});

test("buildGroupRssChannel：无 SITE_URL 时退回带 base 的站内相对地址", () => {
  const withBase = buildGroupRssChannel({
    group: GITHUB_GROUP,
    generatedAt: GENERATED_AT,
    origin: null,
    basePath: "/ai-daily/",
  });
  assert.equal(withBase.link, "/ai-daily/group/github/");
  assert.equal(withBase.selfUrl, "/ai-daily/group/github/rss.xml");

  const rootBase = buildGroupRssChannel({
    group: GITHUB_GROUP,
    generatedAt: GENERATED_AT,
    origin: undefined,
    basePath: "/",
  });
  assert.equal(rootBase.link, "/group/github/");
  assert.equal(rootBase.selfUrl, "/group/github/rss.xml");
});

test("buildGroupRssXml：空分组仍输出合法空频道", () => {
  const xml = buildGroupRssXml({
    items: [makeItem({ group: "ai-news" })],
    sources: [makeSource("github-trending", "GitHub Trending")],
    group: GITHUB_GROUP,
    generatedAt: GENERATED_AT,
    origin: "https://example-user.github.io",
    basePath: "/",
  });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  assert.ok(xml.includes("<title>AI 日报 · GitHub 热榜</title>"));
  assert.ok(xml.includes("<link>https://example-user.github.io/group/github/</link>"));
  assert.ok(
    xml.includes(
      '<atom:link href="https://example-user.github.io/group/github/rss.xml" rel="self" type="application/rss+xml" />',
    ),
  );
  assert.ok(xml.includes(`<lastBuildDate>${new Date(GENERATED_AT).toUTCString()}</lastBuildDate>`));
  assert.equal(xml.includes("<item>"), false);
  assert.ok(xml.endsWith("</rss>\n"));
});

test("buildGroupRssXml：输出条目并做 XML 转义", () => {
  const xml = buildGroupRssXml({
    items: [
      makeItem({
        title: "A &amp; B <tag>",
        url: "https://example.com/x?a=1&b=2",
        heatScore: 100,
        publishedAt: "2026-12-25T00:00:00Z",
        summary: "摘要 <b>加粗</b> & more",
      }),
    ],
    sources: [makeSource("github-trending", "GitHub Trending")],
    group: GITHUB_GROUP,
    generatedAt: GENERATED_AT,
    origin: "https://example-user.github.io",
    basePath: "/",
  });
  assert.ok(xml.includes("<title>A &amp; B &lt;tag&gt;</title>"));
  assert.ok(xml.includes("<link>https://example.com/x?a=1&amp;b=2</link>"));
  assert.ok(xml.includes('<guid isPermaLink="true">https://example.com/x?a=1&amp;b=2</guid>'));
  assert.ok(xml.includes(`<pubDate>${new Date("2026-12-25T00:00:00Z").toUTCString()}</pubDate>`));
  assert.ok(
    xml.includes("<description>来源：GitHub Trending。摘要 &lt;b&gt;加粗&lt;/b&gt; &amp; more</description>"),
  );
  assert.equal((xml.match(/<item>/g) ?? []).length, 1);
});
