import test from "node:test";
import assert from "node:assert/strict";
import {
  buildArticleJsonLd,
  buildCanonical,
  buildCollectionPageJsonLd,
  buildOpenGraph,
  buildWebsiteJsonLd,
  clampText,
  normalizeBasePath,
  normalizeOrigin,
  serializeJsonLd,
  stripBasePath,
} from "../src/lib/seo.ts";

test("buildCanonical 拼接子路径与页面路径，不重复 base、不产生多余斜杠", () => {
  assert.equal(
    buildCanonical("https://example-user.github.io/", "/ai-daily/", "/daily/2026-12-20/"),
    "https://example-user.github.io/ai-daily/daily/2026-12-20/",
  );
  assert.equal(
    buildCanonical("https://example-user.github.io/ai-daily/", "ai-daily", "/ai-daily/daily/2026-12-20/"),
    "https://example-user.github.io/ai-daily/daily/2026-12-20/",
  );
  assert.equal(
    buildCanonical("https://example-user.github.io", "/ai-daily/", "/"),
    "https://example-user.github.io/ai-daily/",
  );
  assert.equal(
    buildCanonical("https://example-user.github.io/", "/", "/search/"),
    "https://example-user.github.io/search/",
  );
});

test("buildCanonical 在无 origin 或非 http(s) origin 时返回 null，不输出 localhost 或相对地址", () => {
  assert.equal(buildCanonical(null, "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical(undefined, "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical("", "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical("not a url", "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical("ftp://example.com", "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical("javascript:alert(1)", "/ai-daily/", "/daily/"), null);
  assert.equal(buildCanonical("localhost:4321", "/ai-daily/", "/daily/"), null);
});

test("normalizeOrigin 只接受 http(s) 并去掉路径与末尾斜杠", () => {
  assert.equal(normalizeOrigin("https://example-user.github.io/ai-daily/"), "https://example-user.github.io");
  assert.equal(normalizeOrigin(new URL("http://example.com/x")), "http://example.com");
  assert.equal(normalizeOrigin("https://EXAMPLE.com:8443/path"), "https://example.com:8443");
  assert.equal(normalizeOrigin(null), null);
  assert.equal(normalizeOrigin(undefined), null);
  assert.equal(normalizeOrigin(""), null);
  assert.equal(normalizeOrigin("ftp://example.com"), null);
  assert.equal(normalizeOrigin("javascript:alert(1)"), null);
  assert.equal(normalizeOrigin("not a url"), null);
});

test("normalizeBasePath 始终以 / 开头结尾；空值与根路径归一为 /", () => {
  assert.equal(normalizeBasePath("ai-daily"), "/ai-daily/");
  assert.equal(normalizeBasePath("/ai-daily"), "/ai-daily/");
  assert.equal(normalizeBasePath(" /ai-daily/ "), "/ai-daily/");
  assert.equal(normalizeBasePath(""), "/");
  assert.equal(normalizeBasePath("/"), "/");
  assert.equal(normalizeBasePath(null), "/");
  assert.equal(normalizeBasePath(undefined), "/");
  assert.equal(normalizeBasePath("//ai//daily"), "/ai/daily/");
});

test("stripBasePath 幂等：带或不带 base 前缀都返回同一页面路径", () => {
  const strippedOnce = stripBasePath("/ai-daily/daily/2026-12-20/", "/ai-daily/");
  assert.equal(strippedOnce, "/daily/2026-12-20/");
  assert.equal(stripBasePath(strippedOnce, "/ai-daily/"), strippedOnce);
  assert.equal(stripBasePath("/daily/2026-12-20/", "/ai-daily/"), "/daily/2026-12-20/");
  assert.equal(stripBasePath("/ai-daily", "/ai-daily/"), "/");
  assert.equal(stripBasePath("/ai-daily/", "/ai-daily/"), "/");
  assert.equal(stripBasePath("/other/", "/ai-daily/"), "/other/");
  assert.equal(stripBasePath("group/cn/", "/ai-daily/"), "/group/cn/");
  assert.equal(stripBasePath("/daily/", "/"), "/daily/");
});

test("buildOpenGraph 无 url/image 时省略 og:url/og:image，twitter:card=summary", () => {
  const tags = buildOpenGraph({ title: "AI 日报", description: "每日 AI 资讯聚合" });
  const byName = new Map(tags.map((tag) => [tag.name, tag.content]));

  assert.equal(byName.get("og:type"), "website");
  assert.equal(byName.get("og:title"), "AI 日报");
  assert.equal(byName.get("og:description"), "每日 AI 资讯聚合");
  assert.equal(byName.get("og:site_name"), "AI 日报");
  assert.equal(byName.get("og:locale"), "zh_CN");
  assert.equal(byName.get("twitter:card"), "summary");
  assert.equal(byName.get("twitter:title"), "AI 日报");
  assert.equal(byName.get("twitter:description"), "每日 AI 资讯聚合");
  assert.equal(byName.has("og:url"), false);
  assert.equal(byName.has("og:image"), false);
  assert.equal(byName.has("og:image:width"), false);
  assert.equal(byName.has("twitter:image"), false);
  assert.equal(tags.some((tag) => tag.kind === "property" && tag.name === "og:url"), false);
});

test("buildOpenGraph 有 url/image 时输出 og:image 尺寸与 twitter:card=summary_large_image", () => {
  const tags = buildOpenGraph({
    title: "AI 日报 · 2026-12-20",
    description: "本期摘要",
    url: "https://example-user.github.io/ai-daily/daily/2026-12-20/",
    imageUrl: "https://example-user.github.io/ai-daily/og-image.png",
    type: "article",
  });
  const byName = new Map(tags.map((tag) => [tag.name, tag.content]));

  assert.equal(byName.get("og:type"), "article");
  assert.equal(byName.get("og:url"), "https://example-user.github.io/ai-daily/daily/2026-12-20/");
  assert.equal(byName.get("og:image"), "https://example-user.github.io/ai-daily/og-image.png");
  assert.equal(byName.get("og:image:width"), "1200");
  assert.equal(byName.get("og:image:height"), "630");
  assert.equal(byName.get("og:image:alt"), "AI 日报 · 2026-12-20");
  assert.equal(byName.get("twitter:card"), "summary_large_image");
  assert.equal(byName.get("twitter:image"), "https://example-user.github.io/ai-daily/og-image.png");
  assert.equal(tags.find((tag) => tag.name === "twitter:card")?.kind, "name");
});

test("serializeJsonLd 转义 < & 与行分隔符，JSON.parse 可还原且不出现原始 </script>", () => {
  const payload = {
    headline: "</script><script>alert(1)</script>",
    text: "a & b",
    lineSeparator: "前\u2028后\u2029尾",
  };
  const serialized = serializeJsonLd(payload);

  assert.equal(serialized.includes("</script>"), false);
  assert.equal(serialized.includes("<"), false);
  assert.equal(serialized.includes(">"), false);
  assert.equal(serialized.includes("&"), false);
  assert.equal(serialized.includes("\u2028"), false);
  assert.equal(serialized.includes("\u2029"), false);
  assert.ok(serialized.includes("\\u003c/script\\u003e"));
  assert.ok(serialized.includes("\\u0026"));
  assert.ok(serialized.includes("\\u2028"));
  assert.ok(serialized.includes("\\u2029"));
  assert.deepEqual(JSON.parse(serialized), payload);
});

test("buildWebsiteJsonLd 有 searchUrl 时带 SearchAction，无 searchUrl 时省略", () => {
  const withSearch = buildWebsiteJsonLd({
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
    description: "多源热度总览与每日摘要",
    searchUrl: "https://example-user.github.io/ai-daily/search/",
  });
  assert.equal(withSearch["@context"], "https://schema.org");
  assert.equal(withSearch["@type"], "WebSite");
  assert.equal(withSearch.name, "AI 日报");
  assert.equal(withSearch.url, "https://example-user.github.io/ai-daily/");
  assert.equal(withSearch.inLanguage, "zh-CN");
  assert.deepEqual(withSearch.publisher, {
    "@type": "Organization",
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
  });
  assert.deepEqual(withSearch.potentialAction, {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: "https://example-user.github.io/ai-daily/search/?q={search_term_string}",
    },
    "query-input": "required name=search_term_string",
  });

  const withoutSearch = buildWebsiteJsonLd({
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
    description: "多源热度总览与每日摘要",
    searchUrl: null,
  });
  assert.equal(Object.hasOwn(withoutSearch, "potentialAction"), false);
});

test("buildArticleJsonLd 的 isPartOf 指回 WebSite，publisher 为 Organization", () => {
  const article = buildArticleJsonLd({
    headline: "AI 日报 · 2026-12-20",
    datePublished: "2026-12-20",
    description: "本期摘要",
    url: "https://example-user.github.io/ai-daily/daily/2026-12-20/",
    websiteUrl: "https://example-user.github.io/ai-daily/",
  });
  assert.equal(article["@context"], "https://schema.org");
  assert.equal(article["@type"], "Article");
  assert.equal(article.headline, "AI 日报 · 2026-12-20");
  assert.equal(article.datePublished, "2026-12-20");
  assert.equal(article.url, "https://example-user.github.io/ai-daily/daily/2026-12-20/");
  assert.equal(article.inLanguage, "zh-CN");
  assert.deepEqual(article.publisher, {
    "@type": "Organization",
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
  });
  assert.deepEqual(article.isPartOf, {
    "@type": "WebSite",
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
  });
});

test("buildCollectionPageJsonLd 输出 CollectionPage + ItemList（position 从 1 递增，isPartOf 指回 WebSite）", () => {
  const collection = buildCollectionPageJsonLd({
    name: "AI 日报 · GitHub 热榜",
    description: "趋势仓库与社区热门项目",
    url: "https://example-user.github.io/ai-daily/group/github/",
    items: [
      { name: "仓库 A", url: "https://github.com/example/a" },
      { name: "仓库 B", url: "https://github.com/example/b" },
    ],
    websiteUrl: "https://example-user.github.io/ai-daily/",
    websiteName: "AI 日报",
  });

  assert.equal(collection["@context"], "https://schema.org");
  assert.equal(collection["@type"], "CollectionPage");
  assert.equal(collection.name, "AI 日报 · GitHub 热榜");
  assert.equal(collection.description, "趋势仓库与社区热门项目");
  assert.equal(collection.url, "https://example-user.github.io/ai-daily/group/github/");
  assert.equal(collection.inLanguage, "zh-CN");
  assert.deepEqual(collection.isPartOf, {
    "@type": "WebSite",
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
  });
  assert.deepEqual(collection.mainEntity, {
    "@type": "ItemList",
    numberOfItems: 2,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "仓库 A", url: "https://github.com/example/a" },
      { "@type": "ListItem", position: 2, name: "仓库 B", url: "https://github.com/example/b" },
    ],
  });
});

test("buildCollectionPageJsonLd 空 items 时不输出 mainEntity", () => {
  const collection = buildCollectionPageJsonLd({
    name: "今日 AI 与开源热点",
    description: "站点说明",
    url: "https://example-user.github.io/ai-daily/",
    items: [],
    websiteUrl: "https://example-user.github.io/ai-daily/",
  });
  assert.equal(Object.hasOwn(collection, "mainEntity"), false);
  assert.equal(collection["@type"], "CollectionPage");
  assert.deepEqual(collection.isPartOf, {
    "@type": "WebSite",
    name: "AI 日报",
    url: "https://example-user.github.io/ai-daily/",
  });
});

test("buildCollectionPageJsonLd 跳过非 http(s) 或非法 URL 的条目，position 保持连续", () => {
  const collection = buildCollectionPageJsonLd({
    name: "聚合",
    description: "说明",
    url: "https://example-user.github.io/ai-daily/",
    items: [
      { name: "非法", url: "not a url" },
      { name: "脚本", url: "javascript:alert(1)" },
      { name: "FTP", url: "ftp://example.com/file" },
      { name: "相对地址", url: "/group/github/" },
      { name: "合法一", url: "https://example.com/1" },
      { name: "合法二", url: "http://example.com/2" },
    ],
    websiteUrl: "https://example-user.github.io/ai-daily/",
    websiteName: "AI 日报",
  });
  const mainEntity = collection.mainEntity as {
    numberOfItems: number;
    itemListElement: Array<{ position: number; name: string; url: string }>;
  };
  assert.equal(mainEntity.numberOfItems, 2);
  assert.deepEqual(
    mainEntity.itemListElement.map((item) => ({ position: item.position, name: item.name })),
    [
      { position: 1, name: "合法一" },
      { position: 2, name: "合法二" },
    ],
  );
});

test("buildCollectionPageJsonLd 最多收录前 10 条合法条目", () => {
  const items = Array.from({ length: 15 }, (_, index) => ({
    name: `条目 ${index + 1}`,
    url: `https://example.com/${index + 1}`,
  }));
  const collection = buildCollectionPageJsonLd({
    name: "聚合",
    description: "说明",
    url: "https://example-user.github.io/ai-daily/",
    items,
    websiteUrl: "https://example-user.github.io/ai-daily/",
    websiteName: "AI 日报",
  });
  const mainEntity = collection.mainEntity as {
    numberOfItems: number;
    itemListElement: Array<{ position: number; name: string; url: string }>;
  };
  assert.equal(mainEntity.numberOfItems, 10);
  assert.equal(mainEntity.itemListElement.length, 10);
  assert.equal(mainEntity.itemListElement[0].name, "条目 1");
  assert.equal(mainEntity.itemListElement[9].name, "条目 10");
  assert.equal(mainEntity.itemListElement[9].position, 10);
  assert.equal(mainEntity.itemListElement.some((item) => item.name === "条目 11"), false);
});

test("clampText 按码点截断不切坏 emoji/代理对，超长时补省略号", () => {
  assert.equal(clampText("短文本", 10), "短文本");
  assert.equal(clampText("😀😀😀", 2), "😀…");
  assert.equal(clampText("😀😀😀", 3), "😀😀😀");
  assert.equal([...clampText("😀😀😀", 2)].length, 2);
  assert.equal(clampText("abcdef", 4), "abc…");
  assert.equal(clampText("abcde", 5), "abcde");
  assert.equal(clampText("hello ", 5), "hell…");
  assert.equal(clampText("abcdef", 0), "…");
});
