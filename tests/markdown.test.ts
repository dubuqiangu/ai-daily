import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanSummaryText,
  escapeMarkdown,
  formatMarkdownTitleLink,
  toSafeHttpUrl,
  truncateChars,
} from "../scripts/lib/text.ts";

test("escapeMarkdown 转义标题中的 Markdown/HTML 特殊字符", () => {
  assert.equal(escapeMarkdown("a]b[c"), "a\\]b\\[c");
  assert.equal(escapeMarkdown("<script>alert(1)</script>"), "\\<script\\>alert\\(1\\)\\</script\\>");
  assert.equal(escapeMarkdown("*_`#|!&\\"), "\\*\\_\\`\\#\\|\\!\\&\\\\");
});

test("formatMarkdownTitleLink 对含括号 URL 使用 <url> 包裹", () => {
  const rendered = formatMarkdownTitleLink("Wiki [test]", "https://example.com/a_(b)");
  assert.equal(rendered, "**[Wiki \\[test\\]](<https://example.com/a_(b)>)**");
});

test("formatMarkdownTitleLink 对 javascript: URL 只输出纯文本标题", () => {
  const rendered = formatMarkdownTitleLink("恶意链接", "javascript:alert(1)");
  assert.equal(rendered, "**恶意链接**");
  assert.equal(rendered.includes("javascript:"), false);
});

test("toSafeHttpUrl 拒绝非 http(s) 协议并把 <script> 编码", () => {
  assert.equal(toSafeHttpUrl("javascript:alert(1)"), null);
  assert.equal(toSafeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  const safe = toSafeHttpUrl("https://example.com/<script>alert(1)</script>");
  assert.ok(safe);
  assert.equal(safe.includes("<"), false);
  assert.equal(safe.includes(">"), false);
});

test("truncateChars 按字符边界截断并追加 …", () => {
  assert.equal(truncateChars("😀😀😀", 2), "😀😀…");
  assert.equal(truncateChars("短文本", 10), "短文本");
});

test("cleanSummaryText 去掉 [图片]/[视频]/[链接] 噪声并压缩空白", () => {
  assert.equal(cleanSummaryText("[图片]  正文 [视频] A\u00a0 B [链接]"), "正文 A B");
});
