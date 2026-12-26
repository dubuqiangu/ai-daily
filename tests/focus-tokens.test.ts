import test from "node:test";
import assert from "node:assert/strict";
import {
  CONTAINMENT_THRESHOLD,
  MIN_TOKENS_FOR_CLUSTER,
  stripPublisherSuffix,
  titleSimilarity,
  tokenizeTitle,
} from "../src/lib/focus-tokens.ts";

function similarityOf(titleA: string, titleB: string): number {
  return titleSimilarity(tokenizeTitle(titleA), tokenizeTitle(titleB));
}

test("导出常量：MIN_TOKENS_FOR_CLUSTER = 3、CONTAINMENT_THRESHOLD = 0.85", () => {
  assert.equal(MIN_TOKENS_FOR_CLUSTER, 3);
  assert.equal(CONTAINMENT_THRESHOLD, 0.85);
});

test("containment：短标题被长标题完整包含（较短侧 ≥ 4 token、交集 ≥ 4、containment ≥ 0.85）时相似度 ≥ 0.85", () => {
  // 短侧 4 token、长侧 8 token：Jaccard 仅 4/8 = 0.5（< 0.6），containment = 4/4 = 1.0
  const shortTokens = tokenizeTitle("Anthropic Claude Opus Sonnet");
  const longTokens = tokenizeTitle(
    "Anthropic launches Claude Opus Sonnet with new safety guardrails for enterprise customers",
  );
  assert.equal(shortTokens.ascii.length, 4);
  assert.equal(longTokens.ascii.length, 8);
  const similarity = titleSimilarity(shortTokens, longTokens);
  assert.equal(similarity, 1);
  assert.ok(similarity >= CONTAINMENT_THRESHOLD);

  // 方向无关：参数交换后相同
  assert.equal(titleSimilarity(longTokens, shortTokens), similarity);

  // 短侧 5 token 全包含于长侧 10 token：Jaccard 0.5，containment 1.0
  assert.equal(
    similarityOf(
      "alpha beta gamma delta epsilon",
      "alpha beta gamma delta epsilon zeta eta theta iota kappa",
    ),
    1,
  );
});

test("containment 低于 0.85 不触发：仍按 Jaccard 结果（4/5 = 0.8 → 取 Jaccard 0.4）", () => {
  // 短侧 5 token、长侧 9 token、交集 4：containment = 4/5 = 0.8 < 0.85；Jaccard = 4/10 = 0.4
  const similarity = similarityOf(
    "alpha beta gamma delta epsilon",
    "alpha beta gamma delta zeta eta theta iota kappa",
  );
  assert.equal(similarity, 0.4);
  assert.ok(similarity < CONTAINMENT_THRESHOLD);
});

test("containment 要求较短侧至少 4 token：3 token 短标题被完全包含也不抬高（3/7）", () => {
  // 短侧 3 token、长侧 7 token、交集 3：containment 理论值 1.0 但短侧不足 4 token → 不生效
  const similarity = similarityOf("alpha beta gamma", "alpha beta gamma delta epsilon zeta eta");
  assert.equal(similarity, 3 / 7);
});

test("短标题门槛：任一侧总 token < 3 时相似度为 0（即使标题完全相同）", () => {
  // 1 token
  assert.equal(similarityOf("OpenAI", "OpenAI"), 0);
  // 2 token（ascii）
  assert.equal(similarityOf("OpenAI GPT", "OpenAI GPT"), 0);
  // 2 token（ascii 1 + cjk 1）
  assert.equal(similarityOf("OpenAI 发布", "OpenAI 发布"), 0);
  // 仅一侧过短
  assert.equal(similarityOf("OpenAI", "OpenAI GPT model release"), 0);
  // 边界：恰好 3 token 允许比较
  assert.equal(similarityOf("OpenAI GPT model", "OpenAI GPT model"), 1);
});

test("数字冲突优先：版本号 5.6 vs 5.7 即使满足 containment 也返回 0", () => {
  // 5.6 vs 5.7：ASCII 完全一致、containment 理论值 1.0，但数字冲突优先
  assert.equal(
    similarityOf(
      "Anthropic Claude Opus 5.6 Sonnet benchmark",
      "Anthropic launches Claude Opus 5.7 Sonnet benchmark results today",
    ),
    0,
  );
  assert.equal(similarityOf("Claude Opus 5.6 benchmark results", "Claude Opus 5.7 benchmark results"), 0);
  assert.equal(similarityOf("GPT-5 launch details", "GPT-5.1 launch details"), 0);
});

test("stripPublisherSuffix：剥离白名单出版方后缀（- / | / – / —、大小写不敏感）", () => {
  assert.equal(stripPublisherSuffix("Foo bar - TechCrunch"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar | The Verge"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar – Ars Technica"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar — Reuters"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar - techcrunch"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar - HACKER NEWS"), "Foo bar");
  assert.equal(stripPublisherSuffix("Foo bar - MIT Technology Review"), "Foo bar");
  assert.equal(stripPublisherSuffix("  Foo bar - TechCrunch  "), "Foo bar");
});

test("stripPublisherSuffix：只剥最后一个分隔符的尾部，不剥中间段", () => {
  assert.equal(stripPublisherSuffix("A - B - TechCrunch"), "A - B");
  assert.equal(stripPublisherSuffix("OpenAI - GPT-5 - The Verge"), "OpenAI - GPT-5");
});

test("stripPublisherSuffix：非白名单后缀、无分隔符、无空白分隔均原样返回", () => {
  assert.equal(stripPublisherSuffix("OpenAI - GPT-5"), "OpenAI - GPT-5");
  assert.equal(stripPublisherSuffix("Foo bar - Some Unknown Blog"), "Foo bar - Some Unknown Blog");
  assert.equal(stripPublisherSuffix("Foo bar TechCrunch"), "Foo bar TechCrunch");
  assert.equal(stripPublisherSuffix("Foo bar -TechCrunch"), "Foo bar -TechCrunch");
  assert.equal(stripPublisherSuffix("Foo bar - "), "Foo bar - ");
  assert.equal(stripPublisherSuffix("TechCrunch"), "TechCrunch");
  assert.equal(stripPublisherSuffix(""), "");
});

test("stripPublisherSuffix：剥离后剩余正文过短（< 2 字符）时保留原标题", () => {
  assert.equal(stripPublisherSuffix("X - TechCrunch"), "X - TechCrunch");
  assert.equal(stripPublisherSuffix(" - TechCrunch"), " - TechCrunch");
});

test("stripPublisherSuffix：中文出版方后缀", () => {
  assert.equal(stripPublisherSuffix("谷歌发布新一代视频生成模型 - 机器之心"), "谷歌发布新一代视频生成模型");
  assert.equal(stripPublisherSuffix("OpenAI 发布新模型 | 36氪"), "OpenAI 发布新模型");
  assert.equal(stripPublisherSuffix("大模型价格战 — 量子位"), "大模型价格战");
  assert.equal(stripPublisherSuffix("苹果新品发布会 - IT之家"), "苹果新品发布会");
  assert.equal(stripPublisherSuffix("AI 编程工具评测 | 少数派"), "AI 编程工具评测");
});

test("stripPublisherSuffix：白名单全部出版方都能被剥离", () => {
  const publishers = [
    "TechCrunch",
    "The Verge",
    "VentureBeat",
    "Ars Technica",
    "Wired",
    "Engadget",
    "ZDNET",
    "Reuters",
    "Bloomberg",
    "The Information",
    "Hacker News",
    "The New York Times",
    "The Wall Street Journal",
    "Financial Times",
    "CNBC",
    "The Guardian",
    "BBC",
    "MIT Technology Review",
    "IEEE Spectrum",
    "InfoQ",
    "36氪",
    "机器之心",
    "量子位",
    "新智元",
    "少数派",
    "虎嗅",
    "极客公园",
    "IT之家",
  ];
  for (const publisher of publishers) {
    assert.equal(
      stripPublisherSuffix(`Headline about models - ${publisher}`),
      "Headline about models",
      `expected publisher suffix stripped: ${publisher}`,
    );
  }
});

test("stripPublisherSuffix 只供聚类前处理：tokenizeTitle 本身不剥后缀", () => {
  const rawTitle = "Foo bar - TechCrunch";
  assert.ok(tokenizeTitle(rawTitle).ascii.includes("techcrunch"));
  assert.equal(tokenizeTitle(stripPublisherSuffix(rawTitle)).ascii.includes("techcrunch"), false);
  assert.deepEqual(tokenizeTitle(stripPublisherSuffix(rawTitle)).ascii, ["foo", "bar"]);
});
