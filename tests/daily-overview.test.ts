import test from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_OVERVIEW_GENERATED_NOTE,
  buildDailyGroupBreakdown,
  generateDailyOverview,
  resolveDailyOverview,
  sanitizeOverviewText,
} from "../src/lib/daily-overview.ts";
import type { DailyDocument, DailyEntry, DailyGroupSection } from "../src/lib/daily-document.ts";

function makeEntry(overrides: Partial<DailyEntry> = {}): DailyEntry {
  return {
    title: "示例标题",
    url: "https://example.com/item",
    summary: null,
    sourceName: null,
    sourceId: null,
    group: null,
    heatLabel: null,
    heatScore: null,
    publishedAt: null,
    matchedSources: [],
    matchedFeed: false,
    ...overrides,
  };
}

function makeSection(overrides: Partial<DailyGroupSection> = {}): DailyGroupSection {
  return {
    heading: "GitHub 热榜",
    groupId: "github",
    groupLabel: "GitHub 热榜",
    entries: [],
    totalCount: null,
    groupHref: null,
    ...overrides,
  };
}

function makeSectionWithCount(count: number, overrides: Partial<DailyGroupSection> = {}): DailyGroupSection {
  return makeSection({
    entries: Array.from({ length: count }, (_, index) => makeEntry({ title: `条目 ${index + 1}` })),
    ...overrides,
  });
}

function makeDocument(overrides: Partial<DailyDocument> = {}): DailyDocument {
  return {
    date: "2026-12-20",
    title: "AI 日报 · 2026-12-20",
    statsLine: "共 466 条，来自 27 个源",
    itemCount: null,
    sourceCount: null,
    generatedText: null,
    overview: null,
    highlights: [],
    sections: [],
    unknown: false,
    ...overrides,
  };
}

test("sanitizeOverviewText：正常文本压缩空白并去掉首尾空白", () => {
  assert.equal(sanitizeOverviewText("  今日  看点\n\n覆盖多个方向。 "), "今日 看点 覆盖多个方向。");
  assert.equal(sanitizeOverviewText(""), "");
  assert.equal(sanitizeOverviewText(" \n\t "), "");
});

test("sanitizeOverviewText：已有句末标点原样保留", () => {
  assert.equal(sanitizeOverviewText("概要已经以句号结束。"), "概要已经以句号结束。");
  assert.equal(sanitizeOverviewText("这是一个问句？"), "这是一个问句？");
  assert.equal(sanitizeOverviewText("这是一个感叹句！"), "这是一个感叹句！");
});

test("sanitizeOverviewText：结尾省略号退到最近完整分句并补句号", () => {
  // 半句前是逗号
  assert.equal(
    sanitizeOverviewText("第一句完整。第二句写到一半，还有半句没有得到…"),
    "第一句完整。第二句写到一半。",
  );
  // 半句前是顿号
  assert.equal(
    sanitizeOverviewText("本期覆盖趋势、产品和生态..."),
    "本期覆盖趋势。",
  );
  // 半句前已经是句号：保留整句
  assert.equal(
    sanitizeOverviewText("这是完整句。\n更多半句没有得到…"),
    "这是完整句。",
  );
  // 分号/冒号也作为分句边界
  assert.equal(sanitizeOverviewText("背景已经交代：后面半句没有写完……"), "背景已经交代。");
});

test("sanitizeOverviewText：只有省略号时返回空串；无分句边界时补句号而不保留省略号", () => {
  assert.equal(sanitizeOverviewText("…"), "");
  assert.equal(sanitizeOverviewText("..."), "");
  assert.equal(sanitizeOverviewText("  ……  "), "");
  assert.equal(sanitizeOverviewText("写到一半没有标点…"), "写到一半没有标点。");
});

test("resolveDailyOverview：文档自带概要优先并经过清洗", () => {
  const resolved = resolveDailyOverview(
    makeDocument({
      overview: "  今日覆盖多个方向，看点集中。 ",
      itemCount: 466,
      sourceCount: 27,
    }),
  );
  assert.deepEqual(resolved, { text: "今日覆盖多个方向，看点集中。", source: "overview" });

  const sanitized = resolveDailyOverview(makeDocument({ overview: "完整一句。后面半句没有得到…" }));
  assert.deepEqual(sanitized, { text: "完整一句。", source: "overview" });
});

test("resolveDailyOverview：概要保持缺失或仅空白/省略号时回退为生成摘要", () => {
  const document = makeDocument({
    overview: null,
    itemCount: 12,
    sourceCount: 4,
  });
  const resolved = resolveDailyOverview(document);
  assert.deepEqual(resolved, {
    text: "本期共 12 条，来自 4 个来源。",
    source: "generated",
  });

  for (const unusableOverview of ["", "   ", "…", "..."]) {
    const fallback = resolveDailyOverview(makeDocument({ overview: unusableOverview, itemCount: 3 }));
    assert.deepEqual(fallback, { text: "本期共 3 条。", source: "generated" });
  }
});

test("resolveDailyOverview：doc.unknown、null 文档与无数据时返回 null", () => {
  assert.equal(
    resolveDailyOverview(makeDocument({ unknown: true, overview: "有概要但结构不可识别。" })),
    null,
  );
  assert.equal(resolveDailyOverview(null), null);
  assert.equal(resolveDailyOverview(makeDocument({ statsLine: null })), null);
});

test("generateDailyOverview：只含规模数字时生成单句总结", () => {
  const generated = generateDailyOverview(makeDocument({ itemCount: 466, sourceCount: 27 }));
  assert.equal(generated, "本期共 466 条，来自 27 个来源。");
  assert.ok(generated?.endsWith("。"));
});

test("generateDailyOverview：只含分组时按 itemCount 与分组生成，且分组名用「」标注", () => {
  const onlyGroups = generateDailyOverview(
    makeDocument({
      itemCount: 0,
      sourceCount: null,
      sections: [
        makeSection({ groupId: "github", heading: "GitHub 热榜", totalCount: 10 }),
        makeSection({ groupId: "papers", heading: "论文", totalCount: 5 }),
      ],
    }),
  );
  assert.equal(
    onlyGroups,
    "本期条目分布在 2 个分组。其中「GitHub 热榜」最多（10 条，约占 67%），「论文」次之（5 条）。",
  );
  assert.equal(onlyGroups?.includes("…"), false);
});

test("generateDailyOverview：完整文档包含规模、分组分布与要点首位来源和标题", () => {
  const generated = generateDailyOverview(
    makeDocument({
      itemCount: 466,
      sourceCount: 27,
      sections: [
        makeSection({ groupId: "github", heading: "GitHub 热榜", totalCount: 14 }),
        makeSection({ groupId: "papers", heading: "论文", totalCount: 5 }),
      ],
      highlights: [
        makeEntry({ title: "cinetic", sourceName: "GitHub Trending" }),
        makeEntry({ title: "第二篇论文", sourceName: "HF Daily Papers" }),
      ],
    }),
  );
  assert.equal(
    generated,
    "本期共 466 条，来自 27 个来源，分布在 2 个分组。其中「GitHub 热榜」最多（14 条，约占 74%），「论文」次之（5 条）。今日要点共 2 条，排在首位的是GitHub Trending 的「cinetic」。",
  );
  const sentences = (generated ?? "").split(/(?<=。)/).filter(Boolean);
  assert.equal(sentences.length, 3);
  for (const sentence of sentences) {
    assert.ok(sentence.endsWith("。"), `句子应以句号结尾：${sentence}`);
  }
  assert.equal(generated?.includes("…"), false);
  assert.equal(generated?.includes("..."), false);
});

test("generateDailyOverview：要点无来源名时省略来源前缀，且不会出现省略号", () => {
  const generated = generateDailyOverview(
    makeDocument({
      itemCount: 3,
      sourceCount: 1,
      highlights: [makeEntry({ title: "无来源标题", sourceName: null })],
    }),
  );
  assert.equal(generated, "本期共 3 条，来自 1 个来源。今日要点共 1 条，排在首位的是「无来源标题」。");
});

test("generateDailyOverview：只用文档已有字段，不读取统计行、抓取时间或条目摘要", () => {
  const generated = generateDailyOverview(
    makeDocument({
      itemCount: 3,
      sourceCount: 1,
      statsLine: "共 999 条，来自 88 个源",
      generatedText: "2026-12-19 23:56",
      sections: [makeSection({ groupId: "github", heading: "GitHub 热榜", entries: [makeEntry({ summary: "不应出现的摘要" })] })],
      highlights: [makeEntry({ title: "真实要点", sourceName: "GitHub Trending", summary: "不应出现的摘要" })],
    }),
  );
  assert.equal(
    generated,
    "本期共 3 条，来自 1 个来源，分布在 1 个分组。全部条目来自 GitHub 热榜。今日要点共 1 条，排在首位的是GitHub Trending 的「真实要点」。",
  );
  assert.equal(generated?.includes("999"), false);
  assert.equal(generated?.includes("88"), false);
  assert.equal(generated?.includes("2026-12-19"), false);
  assert.equal(generated?.includes("不应出现的摘要"), false);
});

test("generateDailyOverview：doc.unknown 时返回 null；无任何数据时返回 null", () => {
  assert.equal(
    generateDailyOverview(makeDocument({ unknown: true, itemCount: 10, sourceCount: 2 })),
    null,
  );
  assert.equal(generateDailyOverview(makeDocument()), null);
});

test("buildDailyGroupBreakdown：只保留有条目的分组并按条数降序，同数保持原顺序", () => {
  const breakdown = buildDailyGroupBreakdown(
    makeDocument({
      sections: [
        makeSectionWithCount(2, { heading: "GitHub 热榜", groupId: "github" }),
        makeSectionWithCount(0, { heading: "AI 新闻", groupId: "ai-news" }),
        makeSectionWithCount(5, { heading: "论文", groupId: "papers" }),
        makeSectionWithCount(2, { heading: "中文源", groupId: "cn" }),
      ],
    }),
  );
  assert.deepEqual(
    breakdown.map((row) => [row.label, row.count, row.sectionIndex]),
    [
      ["论文", 5, 2],
      ["GitHub 热榜", 2, 0],
      ["中文源", 2, 3],
    ],
  );
  assert.deepEqual(
    breakdown.map((row) => row.key),
    ["论文-2", "GitHub 热榜-0", "中文源-3"],
  );
});

test("buildDailyGroupBreakdown：sharePercent 四舍五入，分母为各分组条目合计", () => {
  const breakdown = buildDailyGroupBreakdown(
    makeDocument({
      sections: [
        makeSectionWithCount(1, { heading: "GitHub 热榜", groupId: "github" }),
        makeSectionWithCount(2, { heading: "AI 新闻", groupId: "ai-news" }),
        makeSectionWithCount(5, { heading: "论文", groupId: "papers" }),
      ],
    }),
  );
  assert.deepEqual(
    breakdown.map((row) => [row.label, row.count, row.sharePercent]),
    [
      ["论文", 5, 63],
      ["AI 新闻", 2, 25],
      ["GitHub 热榜", 1, 13],
    ],
  );
});

test("buildDailyGroupBreakdown：totalCount 优先于 entries.length", () => {
  const breakdown = buildDailyGroupBreakdown(
    makeDocument({
      sections: [makeSection({ heading: "GitHub 热榜", groupId: "github", entries: [makeEntry()], totalCount: 20 })],
    }),
  );
  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].count, 20);
  assert.equal(breakdown[0].sharePercent, 100);
});

test("buildDailyGroupBreakdown：href 回退与 groupId 为 null 时 label/accent 回退", () => {
  const breakdown = buildDailyGroupBreakdown(
    makeDocument({
      sections: [
        makeSection({ heading: "GitHub 热榜", groupId: "github", groupHref: "/custom-github/", totalCount: 3 }),
        makeSection({ heading: "论文", groupId: "papers", groupHref: null, totalCount: 2 }),
        makeSection({ heading: "特别策划", groupId: null, groupHref: null, totalCount: 1 }),
      ],
    }),
  );
  const byKey = new Map(breakdown.map((row) => [row.key, row]));
  const githubRow = byKey.get("GitHub 热榜-0");
  assert.equal(githubRow?.href, "/custom-github/");
  assert.equal(githubRow?.label, "GitHub 热榜");
  assert.equal(githubRow?.accent, "#9b8ec4");

  const papersRow = byKey.get("论文-1");
  assert.equal(papersRow?.href, "/group/papers/");
  assert.equal(papersRow?.label, "论文");

  const unknownGroup = byKey.get("特别策划-2");
  assert.equal(unknownGroup?.groupId, null);
  assert.equal(unknownGroup?.label, "特别策划");
  assert.equal(unknownGroup?.href, null);
  assert.equal(unknownGroup?.accent, "var(--muted-foreground)");
});

test("buildDailyGroupBreakdown：全部分组无条目时返回空数组", () => {
  const breakdown = buildDailyGroupBreakdown(
    makeDocument({
      sections: [
        makeSectionWithCount(0, { heading: "GitHub 热榜", groupId: "github" }),
        makeSectionWithCount(0, { heading: "论文", groupId: "papers" }),
      ],
    }),
  );
  assert.deepEqual(breakdown, []);
});

test("DAILY_OVERVIEW_GENERATED_NOTE 为非空的说明文案", () => {
  assert.equal(typeof DAILY_OVERVIEW_GENERATED_NOTE, "string");
  assert.ok(DAILY_OVERVIEW_GENERATED_NOTE.trim().length > 0);
});
