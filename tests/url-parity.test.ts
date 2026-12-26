import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUrl as normalizeScriptsUrl } from "../scripts/lib/url.ts";
import { normalizeFocusUrl } from "../src/lib/focus-url.ts";
import { normalizeUrl as normalizeMatchKeyUrl } from "../src/lib/url.ts";

/**
 * 三份 URL 规范化共用 src/lib/url-core.ts 内核，仅在选项上有既定差异：
 * - scripts/lib/url.ts：抓取去重键（保留 www / hash / query 顺序 / spm，不归一 YouTube）
 * - src/lib/focus-url.ts：聚焦榜 URL 键（去 www / hash、query 排序、去 spm、YouTube 归一、完整 URL）
 * - src/lib/url.ts：日报回填匹配键（同 focus 口径但不归一 YouTube，且只返回 host+path+query）
 * 本文件把共享规则与差异都固定下来，避免三处口径再漂移。
 */

test("url-parity：三份规范化共享内核规则（host 小写、去末尾斜杠、去跟踪参数、arXiv 去版本号并升级 https）", () => {
  const trackingQuery =
    "https://EXAMPLE.COM/post/?utm_source=x&utm_medium=y&ref=hn&ref_src=tw&fbclid=1&gclid=2&mc_cid=3&mc_eid=4&id=42";
  assert.equal(normalizeScriptsUrl(trackingQuery), "https://example.com/post?id=42");
  assert.equal(normalizeFocusUrl(trackingQuery), "https://example.com/post?id=42");
  assert.equal(normalizeMatchKeyUrl(trackingQuery), "example.com/post?id=42");

  for (const rawUrl of [
    "http://arxiv.org/abs/2612.38225v2",
    "https://www.arxiv.org/abs/2612.38225v2",
    "https://arxiv.org/abs/2612.38225v3",
  ]) {
    assert.equal(normalizeScriptsUrl(rawUrl), "https://arxiv.org/abs/2612.38225", rawUrl);
    assert.equal(normalizeFocusUrl(rawUrl), "https://arxiv.org/abs/2612.38225", rawUrl);
    assert.equal(normalizeMatchKeyUrl(rawUrl), "arxiv.org/abs/2612.38225", rawUrl);
  }

  // 非法 / 非 http(s) 输入三份都原样返回（src 匹配键额外小写 + 去末尾斜杠）
  for (const rawUrl of ["not a url", "ftp://example.com/x", ""]) {
    assert.equal(normalizeScriptsUrl(rawUrl), rawUrl);
    assert.equal(normalizeFocusUrl(rawUrl), rawUrl);
  }
  assert.equal(normalizeMatchKeyUrl("ftp://example.com/x"), "ftp://example.com/x");
});

test("url-parity：scripts 抓取去重键保留 www / hash / query 顺序 / spm 且不归一 YouTube（既定口径）", () => {
  assert.equal(
    normalizeScriptsUrl("https://example.com/Path?b=2&a=1#frag"),
    "https://example.com/Path?b=2&a=1#frag",
  );
  assert.equal(normalizeScriptsUrl("https://www.example.com/x"), "https://www.example.com/x");
  assert.equal(
    normalizeScriptsUrl("https://example.com/post?spm=a1.b2&id=42"),
    "https://example.com/post?spm=a1.b2&id=42",
  );
  assert.equal(
    normalizeScriptsUrl("https://youtu.be/abcDEF12345"),
    "https://youtu.be/abcDEF12345",
  );
  assert.equal(
    normalizeScriptsUrl("https://www.youtube.com/watch?v=abcDEF12345&t=30"),
    "https://www.youtube.com/watch?v=abcDEF12345&t=30",
  );
});

test("url-parity：focus 与 src 匹配键在非 YouTube 场景同口径（src 仅去掉协议）", () => {
  const cases = [
    "https://Example.com/Path/?utm_source=x&b=2&a=1#frag",
    "https://www.example.com/post?spm=a1.b2&id=42",
    "https://example.com/a/b/",
    "https://example.com/base",
    "https://example.com/Path?b=2&a=1#frag",
  ];
  for (const rawUrl of cases) {
    const focusNormalized = normalizeFocusUrl(rawUrl);
    const matchKeyNormalized = normalizeMatchKeyUrl(rawUrl);
    assert.equal(
      matchKeyNormalized,
      focusNormalized.replace(/^https?:\/\//, ""),
      `focus 与匹配键不一致：${rawUrl}`,
    );
  }

  // 无 www / hash / query 顺序 / spm 差异时，scripts 与 focus 完全一致
  for (const rawUrl of [
    "https://example.com/path/?utm_source=x&utm_medium=y",
    "http://arxiv.org/abs/2612.38225v2",
    "https://example.com/a/b/",
    "https://example.com/base",
  ]) {
    assert.equal(normalizeFocusUrl(rawUrl), normalizeScriptsUrl(rawUrl), rawUrl);
  }
});

test("url-parity：focus 独有规则（去 www / hash、query 排序、去 spm、YouTube 归一、保留完整 URL）", () => {
  assert.equal(
    normalizeFocusUrl("https://example.com/Path?utm_source=x&b=2&a=1#frag"),
    "https://example.com/Path?a=1&b=2",
  );
  assert.equal(normalizeFocusUrl("https://www.example.com/x"), "https://example.com/x");
  assert.equal(
    normalizeFocusUrl("https://example.com/post?spm=a1.b2&id=42"),
    "https://example.com/post?id=42",
  );
  assert.equal(
    normalizeFocusUrl("https://www.YouTube.com/watch?v=abcDEF12345&t=30"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  assert.equal(
    normalizeFocusUrl("https://youtu.be/abcDEF12345"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  // 匹配键不归一 YouTube，只去掉协议并做 query 排序
  assert.equal(
    normalizeMatchKeyUrl("https://www.YouTube.com/watch?v=abcDEF12345&t=30"),
    "youtube.com/watch?t=30&v=abcDEF12345",
  );
  assert.equal(normalizeMatchKeyUrl("https://youtu.be/abcDEF12345"), "youtu.be/abcDEF12345");
});
