import test from "node:test";
import assert from "node:assert/strict";
import { escapeXml, xmlDate } from "../src/lib/xml.ts";
import { buildRssXml, rssPubDate, type RssChannel, type RssItem } from "../src/lib/rss.ts";
import { buildSitemapXml } from "../src/lib/sitemap.ts";

test("escapeXml 转义 & < > \" ' 五个预定义实体", () => {
  assert.equal(
    escapeXml(`<a href="x" title='y'>&</a>`),
    "&lt;a href=&quot;x&quot; title=&apos;y&apos;&gt;&amp;&lt;/a&gt;",
  );
  assert.equal(escapeXml("plain text"), "plain text");
  assert.equal(escapeXml("a &amp; b"), "a &amp;amp; b");
});

test("xmlDate 按东八区输出 YYYY-MM-DD，空值与非法日期返回 null", () => {
  assert.equal(xmlDate("2026-12-19T17:20:07.042Z"), "2026-12-20");
  assert.equal(xmlDate("2026-12-19T15:59:59Z"), "2026-12-19");
  assert.equal(xmlDate("2026-12-20"), "2026-12-20");
  assert.equal(xmlDate("2026-12-20T00:00:00+08:00"), "2026-12-20");
  assert.equal(xmlDate(null), null);
  assert.equal(xmlDate(undefined), null);
  assert.equal(xmlDate(""), null);
  assert.equal(xmlDate("not-a-date"), null);
});

test("rssPubDate 期号日期按东八区当天 00:00 转 RFC 822", () => {
  const pubDate = rssPubDate("2026-12-20");
  assert.equal(pubDate, "Sat, 19 Dec 2026 16:00:00 GMT");
  assert.equal(Date.parse(pubDate), Date.parse("2026-12-19T16:00:00.000Z"));
});

test("rssPubDate 非法日期回退 fallbackIso，再非法则回退 Unix 纪元", () => {
  const fallbackIso = "2026-12-19T17:20:07.042Z";
  assert.equal(rssPubDate("not-a-date", fallbackIso), new Date(fallbackIso).toUTCString());
  assert.equal(rssPubDate("", fallbackIso), new Date(fallbackIso).toUTCString());
  assert.equal(rssPubDate("not-a-date", "also-bad"), new Date(0).toUTCString());
  assert.equal(rssPubDate("not-a-date"), new Date(0).toUTCString());
  assert.equal(rssPubDate("not-a-date", null), new Date(0).toUTCString());
});

function makeRssFixture(): { channel: RssChannel; items: RssItem[] } {
  return {
    channel: {
      title: "AI & 日报",
      link: "https://example-user.github.io/ai-daily/",
      description: "AI 与开源信息聚合 <多源>",
      language: "zh-CN",
      lastBuildDate: "Sat, 19 Dec 2026 16:00:00 GMT",
      selfUrl: "https://example-user.github.io/ai-daily/rss.xml",
    },
    items: [
      {
        title: `OpenAI <Agent> & "friends"`,
        link: "https://example-user.github.io/ai-daily/daily/2026-12-20/",
        guid: "https://example-user.github.io/ai-daily/daily/2026-12-20/",
        pubDate: "Sat, 19 Dec 2026 16:00:00 GMT",
        description: `摘要: a > b & c's "quote"`,
      },
    ],
  };
}

test("buildRssXml 含 XML 声明、atom:link、转义条目与 isPermaLink=\"true\"", () => {
  const { channel, items } = makeRssFixture();
  const xml = buildRssXml(channel, items);

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  assert.ok(xml.includes('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">'));
  assert.ok(xml.includes("<title>AI &amp; 日报</title>"));
  assert.ok(xml.includes("<description>AI 与开源信息聚合 &lt;多源&gt;</description>"));
  assert.ok(xml.includes("<language>zh-CN</language>"));
  assert.ok(xml.includes("<lastBuildDate>Sat, 19 Dec 2026 16:00:00 GMT</lastBuildDate>"));
  assert.ok(
    xml.includes(
      '<atom:link href="https://example-user.github.io/ai-daily/rss.xml" rel="self" type="application/rss+xml" />',
    ),
  );
  assert.ok(xml.includes('<guid isPermaLink="true">https://example-user.github.io/ai-daily/daily/2026-12-20/</guid>'));
  assert.ok(xml.includes("<title>OpenAI &lt;Agent&gt; &amp; &quot;friends&quot;</title>"));
  assert.ok(xml.includes("<description>摘要: a &gt; b &amp; c&apos;s &quot;quote&quot;</description>"));
  assert.equal(xml.includes("<Agent>"), false);
  assert.equal(xml.includes(`<description>摘要: a > b`), false);
  assert.ok(xml.endsWith("</rss>\n"));
});

test("buildRssXml 省略未提供的 language / lastBuildDate / selfUrl，且无条目时仍输出合法频道", () => {
  const xml = buildRssXml(
    {
      title: "AI 日报",
      link: "https://example-user.github.io/ai-daily/",
      description: "频道说明",
    },
    [],
  );
  assert.ok(xml.includes("  <channel>"));
  assert.equal(xml.includes("<language>"), false);
  assert.equal(xml.includes("<lastBuildDate>"), false);
  assert.equal(xml.includes("atom:link"), false);
  assert.equal(xml.includes("<item>"), false);
  assert.ok(xml.endsWith("</rss>\n"));
});

test("buildSitemapXml 输出 urlset 命名空间；有 lastmod 才输出，且转义 loc/lastmod", () => {
  const xml = buildSitemapXml([
    { loc: "https://example-user.github.io/ai-daily/" },
    {
      loc: "https://example-user.github.io/ai-daily/search/?a=1&b=2",
      lastmod: "2026-12-20",
    },
    {
      loc: "https://example-user.github.io/ai-daily/daily/2026-12-19/",
      lastmod: "2026-12-19",
    },
  ]);

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.equal((xml.match(/<url>/g) ?? []).length, 3);
  assert.ok(xml.includes("<loc>https://example-user.github.io/ai-daily/</loc>"));
  assert.ok(xml.includes("<loc>https://example-user.github.io/ai-daily/search/?a=1&amp;b=2</loc>"));
  assert.ok(xml.includes("<lastmod>2026-12-20</lastmod>"));
  assert.ok(xml.includes("<lastmod>2026-12-19</lastmod>"));
  assert.equal((xml.match(/<lastmod>/g) ?? []).length, 2);
  assert.equal(xml.includes("<loc>https://example-user.github.io/ai-daily/search/?a=1&b=2</loc>"), false);
  assert.ok(xml.endsWith("</urlset>\n"));

  const empty = buildSitemapXml([]);
  assert.ok(empty.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.equal(empty.includes("<url>"), false);
});
