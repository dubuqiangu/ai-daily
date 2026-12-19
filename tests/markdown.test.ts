import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanSummaryText,
  escapeMarkdown,
  formatMarkdownTitleLink,
  toSafeHttpUrl,
  truncateAtBoundary,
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

test("truncateAtBoundary：未超长原样返回；超长在标点/空白处截断并加 …，不超过上限", () => {
  assert.equal(truncateAtBoundary("短摘要，不截断。", 150), "短摘要，不截断。");
  const longText =
    "这是一款名为《江山时序》的中国历史交互地图，涵盖公元前 403 年至今的 18 个历史时期，拖动时间轴即可查看疆域变化。" +
    "它支持古今地名对照、城市查询、历史人物行迹、疆域面积变化对比，并提供事件年鉴与朝代切换动画，适合历史爱好者探索使用。" +
    "同时还提供行政区划沿革、战争战役标注、古今地图叠加、时间轴导出与分享功能，帮助读者更直观地理解中国历史地理变迁。";
  const truncated = truncateAtBoundary(longText, 150);
  assert.ok(Array.from(truncated).length <= 151);
  assert.ok(truncated.endsWith("…"));
  // 在标点/空白处断句：body 之后的那个原文字符是标点或空白
  const body = truncated.slice(0, -1);
  const boundaryCharacter = longText[Array.from(body).length] ?? "";
  assert.ok(/[。；，！？、\s]/.test(boundaryCharacter));
  assert.ok(Array.from(body).length >= 90);
});

test("截断后的摘要 Markdown 转义仍正确且不超长", () => {
  const noisy = "Summary with <script>alert(1)</script> and [link](javascript:alert(1)) " + "文字".repeat(120);
  const truncated = truncateAtBoundary(cleanSummaryText(noisy), 150);
  assert.ok(Array.from(truncated).length <= 151);
  const rendered = escapeMarkdown(truncated);
  // 转义会插入反斜杠（每处 +1），但内容长度仍受截断上限约束
  assert.ok(Array.from(rendered).length <= 151 + 20);
  assert.equal(/<script>/.test(rendered), false);
  assert.ok(rendered.includes("\\<script\\>"));
  assert.ok(rendered.includes("\\[link\\]"));
  assert.ok(rendered.endsWith("…"));
});

test("cleanSummaryText 去掉 [图片]/[视频]/[链接] 噪声并压缩空白", () => {
  assert.equal(cleanSummaryText("[图片]  正文 [视频] A\u00a0 B [链接]"), "正文 A B");
});
