import test from "node:test";
import assert from "node:assert/strict";
import {
  FOCUS_BOARD_SIZE,
  FOCUS_WINDOW_DAYS,
  buildFocusBoard,
  buildFocusBoards,
  normalizeFocusUrl,
  selectFocusArchiveDates,
  sourceOrgId,
  titleSimilarity,
  tokenizeTitle,
  type FocusArchive,
  type FocusBoard,
  type FocusEntry,
} from "../src/lib/focus.ts";
import { normalizeUrl } from "../scripts/lib/url.ts";
import { stripPublisherSuffix } from "../src/lib/focus-tokens.ts";
import type { FeedItem } from "../src/lib/types.ts";

function makeFeedItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: "focus-item-base",
    title: "示例条目",
    url: "https://example.com/base",
    sourceId: "hacker-news",
    group: "ai-news",
    heat: null,
    heatScore: null,
    heatLabel: null,
    matchedSources: [],
    publishedAt: "2026-12-20T00:00:00.000Z",
    summary: null,
    summarySource: null,
    ...overrides,
  };
}

function makeArchive(date: string, items: FeedItem[], generatedAt?: string): FocusArchive {
  return generatedAt === undefined ? { date, items } : { date, items, generatedAt };
}

function entryById(board: FocusBoard, id: string): FocusEntry {
  const entry = board.entries.find((candidate) => candidate.id === id);
  assert.ok(entry, `expected entry ${id} in board`);
  return entry;
}

test("normalizeFocusUrl：host 小写、去 www/跟踪参数/末尾斜杠/hash，YouTube 归一为 video id，arXiv 去版本号", () => {
  assert.equal(
    normalizeFocusUrl("https://www.YouTube.com/watch?v=abcDEF12345&t=30"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  assert.equal(
    normalizeFocusUrl("https://youtu.be/abcDEF12345"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  assert.equal(
    normalizeFocusUrl("https://www.youtube.com/shorts/abcDEF12345"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  assert.equal(
    normalizeFocusUrl("https://Example.com/Path/?utm_source=x&b=2&a=1#frag"),
    "https://example.com/Path?a=1&b=2",
  );
  assert.equal(
    normalizeFocusUrl("http://arxiv.org/abs/2612.38225v2"),
    "https://arxiv.org/abs/2612.38225",
  );
  assert.equal(normalizeFocusUrl("not a url"), "not a url");
});

test("normalizeFocusUrl 与 scripts/lib/url.ts normalizeUrl 共用 url-core 内核（parity + 既定差异）", () => {
  const parityCases = [
    "https://example.com/path/?utm_source=x&utm_medium=y",
    "http://arxiv.org/abs/2612.38225v2",
    "https://www.arxiv.org/abs/2612.38225v2",
    "https://example.com/a/b/",
    "https://example.com/base",
    "not a url",
    "ftp://example.com/x",
  ];
  for (const rawUrl of parityCases) {
    assert.equal(
      normalizeFocusUrl(rawUrl),
      normalizeUrl(rawUrl),
      `parity failed for ${rawUrl}`,
    );
  }

  // 既定差异：focus 额外做 searchParams 排序、去 hash、去 www、YouTube 归一（scripts 保留原样）
  assert.equal(
    normalizeFocusUrl("https://example.com/Path?utm_source=x&b=2&a=1#frag"),
    "https://example.com/Path?a=1&b=2",
  );
  assert.equal(normalizeUrl("https://example.com/Path?b=2&a=1#frag"), "https://example.com/Path?b=2&a=1#frag");
  assert.equal(normalizeFocusUrl("https://www.example.com/x"), "https://example.com/x");
  assert.equal(normalizeUrl("https://www.example.com/x"), "https://www.example.com/x");
  assert.equal(
    normalizeFocusUrl("https://youtu.be/abcDEF12345"),
    "https://youtube.com/watch?v=abcDEF12345",
  );
  assert.equal(normalizeUrl("https://youtu.be/abcDEF12345"), "https://youtu.be/abcDEF12345");
});

test("tokenizeTitle：去 URL、ASCII 词 ≥3 且去停用词（含 launches/announces 等）、纯数字不算 ascii、CJK 取 bigram 丢单字、数字单独收集", () => {
  assert.deepEqual(tokenizeTitle("How AI 新模型 https://example.com/x 2026"), {
    ascii: [],
    cjk: ["新模", "模型"],
    numbers: ["2026"],
  });
  assert.deepEqual(tokenizeTitle("OpenAI releases GPT-6 with 新功能"), {
    ascii: ["openai", "gpt"],
    cjk: ["新功", "功能"],
    numbers: ["6"],
  });
  assert.deepEqual(tokenizeTitle("Anthropic launches Claude Opus 5.6 与 Sonnet 5.6"), {
    ascii: ["anthropic", "claude", "opus", "sonnet"],
    cjk: [],
    numbers: ["5.6"],
  });
  assert.deepEqual(tokenizeTitle("GPT-Live-1.2 发布"), {
    ascii: ["gpt", "live"],
    cjk: ["发布"],
    numbers: ["1.2"],
  });
  assert.deepEqual(tokenizeTitle("单"), { ascii: [], cjk: [], numbers: [] });
  assert.deepEqual(tokenizeTitle(""), { ascii: [], cjk: [], numbers: [] });
});

test("titleSimilarity：三路取最大、版本/数字冲突守卫（5.6 vs 5.7、2025 vs 2026、5 个 vs 6 个）、极短标题不参与聚类、0.6 边界", () => {
  // 中英混排 Opus：ASCII 路径 4/4 = 1
  const opusChinese = tokenizeTitle("Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6");
  const opusEnglish = tokenizeTitle("Anthropic launches Claude Opus 5.6 and Sonnet 5.6");
  assert.equal(titleSimilarity(opusChinese, opusEnglish), 1);

  // 极短标题门槛：任一侧总 token < 3（「Gemini Helium」只有 2 个词）不参与聚类 → 0
  const helium = tokenizeTitle("Gemini Helium");
  const heliumCn = tokenizeTitle("Gemini Helium来了！");
  assert.equal(titleSimilarity(helium, heliumCn), 0);

  // 合并集路径：3 token 且 ascii 只有 2 个词时不走 ASCII 路径，按合并集 Jaccard 3/4 = 0.75
  const heliumArrives = tokenizeTitle("Gemini Helium来了 arrives");
  assert.equal(titleSimilarity(heliumCn, heliumArrives), 0.75);

  // 版本冲突：5.6 vs 5.7、GPT-5 vs GPT-5.1 → 0
  assert.equal(
    titleSimilarity(
      tokenizeTitle("Claude Opus 5.6 benchmark results"),
      tokenizeTitle("Claude Opus 5.7 benchmark results"),
    ),
    0,
  );
  assert.equal(
    titleSimilarity(tokenizeTitle("GPT-5 launch details"), tokenizeTitle("GPT-5.1 launch details")),
    0,
  );
  // 年份 / 数量冲突：2025 vs 2026、5 个 vs 6 个 → 0
  assert.equal(
    titleSimilarity(
      tokenizeTitle("OpenAI 2025 年度回顾"),
      tokenizeTitle("OpenAI 2026 年度回顾"),
    ),
    0,
  );
  assert.equal(
    titleSimilarity(
      tokenizeTitle("Claude 发布 5 个新模型"),
      tokenizeTitle("Claude 发布 6 个新模型"),
    ),
    0,
  );
  // 一方有数字另一方没有 → 不拦截
  assert.equal(
    titleSimilarity(
      tokenizeTitle("GPT-5 benchmark results"),
      tokenizeTitle("GPT benchmark results"),
    ),
    1,
  );

  // 阈值恰好 0.6 边界：3/5 = 0.6；3/6 = 0.5 不达标
  assert.equal(
    titleSimilarity(tokenizeTitle("alpha beta gamma"), tokenizeTitle("alpha beta gamma delta epsilon")),
    0.6,
  );
  assert.equal(
    titleSimilarity(
      tokenizeTitle("alpha beta gamma"),
      tokenizeTitle("alpha beta gamma delta epsilon zeta"),
    ),
    0.5,
  );

  // CJK 路径：合并集被 ascii 噪声稀释到 0.571，但 CJK bigram 路径 12/12 = 1
  const cjkPure = tokenizeTitle("谷歌发布新一代视频生成模型");
  const cjkWithAsciiNoise = tokenizeTitle(
    "谷歌发布新一代视频生成模型 alpha beta gamma delta epsilon zeta eta theta iota",
  );
  assert.ok(
    titleSimilarity(cjkPure, cjkWithAsciiNoise) === 1,
    "CJK 路径应取到 1.0 而不是被 ascii 稀释",
  );
});

test("sourceOrgId：official 组按厂商归一，其余组与未知 id 回退 sourceId", () => {
  assert.equal(sourceOrgId("openai-news", "official"), "openai");
  assert.equal(sourceOrgId("yt-openai", "official"), "openai");
  assert.equal(sourceOrgId("google-ai-blog", "official"), "google");
  assert.equal(sourceOrgId("yt-deepmind", "official"), "google");
  assert.equal(sourceOrgId("meta-newsroom", "official"), "meta");
  assert.equal(sourceOrgId("cursor-changelog", "official"), "cursor");
  assert.equal(sourceOrgId("github-ai-ml", "official"), "github");
  assert.equal(sourceOrgId("yt-cohere", "official"), "cohere");
  assert.equal(sourceOrgId("yt-qwen", "official"), "qwen");
  // 已禁用并从厂商表移除的来源不再归一，回退 sourceId 本身
  assert.equal(sourceOrgId("x-openai", "official"), "x-openai");
  assert.equal(sourceOrgId("weibo-moonshot", "official"), "weibo-moonshot");
  assert.equal(sourceOrgId("bili-moonshot", "official"), "bili-moonshot");
  assert.equal(sourceOrgId("unknown-official-source", "official"), "unknown-official-source");
  assert.equal(sourceOrgId("hacker-news", "ai-news"), "hacker-news");
});

test("selectFocusArchiveDates：闭区间窗口含边界、排除窗口外与非法日期，结果升序去重", () => {
  const availableDates = [
    "2026-12-13", // anchor - 7，weekly 排除、monthly 纳入
    "2026-12-20", // 锚点
    "2026-12-14", // anchor - 6，weekly 纳入
    "2026-12-19",
    "2026-12-19", // 重复
    "2026-12-21", // 晚于锚点，排除
    "2026-02-31",
    "not-a-date",
  ];
  assert.deepEqual(selectFocusArchiveDates(availableDates, "2026-12-20", 7), [
    "2026-12-14",
    "2026-12-19",
    "2026-12-20",
  ]);
  assert.deepEqual(selectFocusArchiveDates(availableDates, "2026-12-20", 1), ["2026-12-20"]);
  assert.deepEqual(selectFocusArchiveDates(availableDates, "2026-12-20", 8), [
    "2026-12-13",
    "2026-12-14",
    "2026-12-19",
    "2026-12-20",
  ]);
  assert.deepEqual(selectFocusArchiveDates(availableDates, "2026-02-31", 7), []);
});

test("buildFocusBoard：同 URL 跨源合并，matchedSources 计入来源与机构，leader 取最高 heatScore，related 按 org 聚合", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "url-leader",
          title: "Alpha story launch",
          url: "https://example.com/story",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 100,
          heat: 500,
          heatLabel: "500 points",
          matchedSources: ["techmeme"],
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "url-follower",
          title: "Alpha story launch (更新)",
          url: "https://www.example.com/story/?utm_source=feed#top",
          sourceId: "aihot",
          group: "ai-news",
          heatScore: 80,
          publishedAt: "2026-12-19T00:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.candidateCount, 2);
  assert.equal(board.clusterCount, 1);
  assert.equal(board.entries.length, 1);
  const [entry] = board.entries;
  assert.equal(entry.id, "url-leader");
  assert.equal(entry.heatScore, 100);
  assert.equal(entry.heat, 500);
  assert.equal(entry.heatLabel, "500 points");
  assert.equal(entry.sourceCount, 3); // hacker-news + matchedSources techmeme + aihot
  assert.equal(entry.relatedTotal, 2);
  assert.equal(entry.daysOn, 1);
  assert.equal(entry.scoredDays, 1);
  assert.equal(entry.mergedCount, 2);
  // 60（热度）+ 20（共现，3 家机构）+ 0（daily 无持续）+ 0（首发）+ 10（时效）= 90
  assert.equal(entry.focusScore, 90);
  assert.deepEqual(entry.reasons, ["multi-source", "top-of-source", "fresh"]);
  // 同 URL 单元内的 aihot 不是其他 unit 的 leader，按新契约只能以仅同链接收录占位；
  // 排序按 sourceId 升序：aihot、techmeme，title/url/group 均为 null
  assert.deepEqual(entry.related, [
    {
      sourceId: "aihot",
      orgId: "aihot",
      title: null,
      url: null,
      group: null,
    },
    {
      sourceId: "techmeme",
      orgId: "techmeme",
      title: null,
      url: null,
      group: null,
    },
  ]);
});

test("buildFocusBoard：标题 Jaccard 0.6 合并、0.4 不合并，threshold 可覆盖", () => {
  const archives = [
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "cluster-a",
        title: "alpha beta gamma",
        url: "https://example.com/a",
        sourceId: "hacker-news",
        heatScore: 50,
        publishedAt: "2026-12-20T00:00:00.000Z",
      }),
      makeFeedItem({
        id: "cluster-b",
        title: "alpha beta gamma delta epsilon",
        url: "https://example.com/b",
        sourceId: "techmeme",
        heatScore: 50,
        publishedAt: "2026-12-20T06:00:00.000Z",
      }),
      makeFeedItem({
        id: "cluster-c",
        title: "alpha beta zeta eta theta iota",
        url: "https://example.com/c",
        sourceId: "aihot",
        heatScore: 50,
        publishedAt: "2026-12-20T03:00:00.000Z",
      }),
    ]),
  ];
  const board = buildFocusBoard(archives, "daily");
  // A {alpha,beta,gamma} 与 B {alpha,beta,gamma,delta,epsilon}：3/5 = 0.6 → 合并；C 与两者均 < 0.6
  assert.equal(board.clusterCount, 2);
  assert.equal(board.entries.length, 2);
  const merged = entryById(board, "cluster-b"); // 同分时 publishedAt 更新者为 leader
  assert.equal(merged.sourceCount, 2);
  assert.equal(merged.relatedTotal, 1);
  assert.equal(merged.mergedCount, 2);
  assert.equal(merged.focusScore, 50); // 30 热度 + 10 共现 + 10 时效
  assert.deepEqual(merged.reasons, ["multi-source", "fresh"]);
  assert.deepEqual(merged.related, [
    {
      sourceId: "hacker-news",
      orgId: "hacker-news",
      title: "alpha beta gamma",
      url: "https://example.com/a",
      group: "ai-news",
    },
  ]);
  const solo = entryById(board, "cluster-c");
  assert.equal(solo.focusScore, 40); // 30 热度 + 10 时效
  assert.deepEqual(solo.reasons, ["fresh"]);

  // 2/5 = 0.4：默认不合并，阈值降到 0.4 才合并
  const boundaryArchives = [
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "pair-a",
        title: "alpha beta gamma",
        url: "https://example.com/pair-a",
        sourceId: "hacker-news",
        heatScore: 50,
      }),
      makeFeedItem({
        id: "pair-b",
        title: "alpha beta delta epsilon",
        url: "https://example.com/pair-b",
        sourceId: "techmeme",
        heatScore: 50,
      }),
    ]),
  ];
  assert.equal(buildFocusBoard(boundaryArchives, "daily").clusterCount, 2);
  const relaxed = buildFocusBoard(boundaryArchives, "daily", { similarityThreshold: 0.4 });
  assert.equal(relaxed.clusterCount, 1);
  assert.equal(relaxed.entries.length, 1);
  assert.equal(relaxed.entries[0].sourceCount, 2);
});

test("buildFocusBoard：同源同事件近重复标题合并；同厂商官网 + YouTube 合并后 sourceCount 仍为 1", () => {
  // 同一来源（aihot）不同天发的同一事件近重复标题：允许合并；两天都有排名分 → scoredDays=2 → 持续 4 分
  const sameSourceBoard = buildFocusBoard(
    [
      makeArchive("2026-12-19", [
        makeFeedItem({
          id: "same-source-a",
          title: "Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6",
          url: "https://example.com/same-source-a",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-19T08:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "same-source-b",
          title: "Anthropic 发布 Claude Opus 5.6 和 Sonnet 5.6，智能成本大幅下降",
          url: "https://example.com/same-source-b",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  assert.equal(sameSourceBoard.clusterCount, 1);
  assert.equal(sameSourceBoard.entries.length, 1);
  const sameSourceEntry = sameSourceBoard.entries[0];
  assert.equal(sameSourceEntry.id, "same-source-b"); // publishedAt 更新者当 leader
  assert.equal(sameSourceEntry.sourceCount, 1); // 同机构只算 1 家
  assert.equal(sameSourceEntry.relatedTotal, 0);
  assert.equal(sameSourceEntry.mergedCount, 2);
  assert.equal(sameSourceEntry.daysOn, 2);
  assert.equal(sameSourceEntry.scoredDays, 2);
  assert.equal(sameSourceEntry.focusScore, 44); // 30 热度 + 0 共现 + 4（持续）+ 0 + 10（时效）
  assert.deepEqual(sameSourceEntry.reasons, ["persistent", "fresh"]);
  assert.deepEqual(sameSourceEntry.related, []);

  // 同厂商官网 + YouTube 同题：合并为 1 条，sourceCount 仍为 1（同厂商算 1 家），leader 非 YouTube，related 为空
  const sameVendorMergeBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "org-blog",
          title: "alpha beta gamma",
          url: "https://openai.com/same-topic",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "org-youtube",
          title: "alpha beta gamma",
          url: "https://www.youtube.com/watch?v=abcdefghijk",
          sourceId: "yt-openai",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T06:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(sameVendorMergeBoard.clusterCount, 1);
  assert.equal(sameVendorMergeBoard.entries.length, 1);
  const vendorMergeEntry = sameVendorMergeBoard.entries[0];
  assert.equal(vendorMergeEntry.id, "org-blog");
  assert.equal(vendorMergeEntry.sourceId, "openai-news");
  assert.equal(vendorMergeEntry.sourceCount, 1);
  assert.equal(vendorMergeEntry.relatedTotal, 0);
  assert.equal(vendorMergeEntry.mergedCount, 2);
  assert.equal(vendorMergeEntry.focusScore, 40); // 30（热度）+ 0（同厂商 1 家）+ 0 + 0 + 10（时效）
  assert.deepEqual(vendorMergeEntry.reasons, ["fresh"]);
  assert.deepEqual(vendorMergeEntry.related, []);
});

test("buildFocusBoard：中英混排 Opus 标题合并、纯 CJK bigram 路径合并、版本冲突不合并、极短标题不合并", () => {
  // 中英混排 Opus 5.6（aihot 中文 + techpresso 英文）：ASCII 路径 4/4 合并
  const opusBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "opus-cn",
          title: "Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6",
          url: "https://example.com/opus-cn",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "opus-en",
          title: "Anthropic launches Claude Opus 5.6 and Sonnet 5.6",
          url: "https://example.com/opus-en",
          sourceId: "techpresso",
          heatScore: 50,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(opusBoard.clusterCount, 1);
  const opusEntry = opusBoard.entries[0];
  assert.equal(opusEntry.id, "opus-cn");
  assert.equal(opusEntry.sourceCount, 2);
  assert.equal(opusEntry.relatedTotal, 1);
  assert.equal(opusEntry.focusScore, 50); // 30 热度 + 10 共现 + 10 时效
  assert.deepEqual(opusEntry.reasons, ["multi-source", "fresh"]);
  assert.equal(opusEntry.related[0].sourceId, "techpresso");
  assert.equal(opusEntry.related[0].orgId, "techpresso");

  // 纯 CJK 标题：bigram 路径合并（12/15 ≈ 0.8）
  const cjkBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "cjk-base",
          title: "谷歌发布新一代视频生成模型",
          url: "https://example.com/cjk-base",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "cjk-upgrade",
          title: "谷歌发布新一代视频生成模型升级版",
          url: "https://example.com/cjk-upgrade",
          sourceId: "aibase",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(cjkBoard.clusterCount, 1);
  assert.equal(cjkBoard.entries[0].sourceCount, 2);

  // 版本冲突：5.6 vs 5.7 不合并（ASCII 完全一致也不行）
  const versionBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "version-56",
          title: "Claude Opus 5.6 benchmark results",
          url: "https://example.com/version-56",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "version-57",
          title: "Claude Opus 5.7 benchmark results",
          url: "https://example.com/version-57",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(versionBoard.clusterCount, 2);
  assert.equal(versionBoard.entries.length, 2);

  // 极短标题（「Gemini Helium」总 token 2 < 3）：不参与聚类，与「Gemini Helium来了！」保持 2 条
  const shortTitleBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "helium-en",
          title: "Gemini Helium",
          url: "https://blog.google/technology/gemini-helium",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "helium-cn",
          title: "Gemini Helium来了！",
          url: "https://example.com/helium-cn",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(shortTitleBoard.clusterCount, 2);
  assert.equal(shortTitleBoard.entries.length, 2);
  assert.deepEqual(
    shortTitleBoard.entries.map((entry) => entry.id).sort(),
    ["helium-cn", "helium-en"],
  );
});

test("buildFocusBoard：URL 单元内非 leader 标题也能命中合并（同厂商官网博客 + YouTube 同题合 1 条）", () => {
  const voyagerBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        // 同一官网 URL：aihot 中文标题（heatScore 0）当 leader，openai-news 英文标题（heatScore null）
        makeFeedItem({
          id: "voyager-aihot",
          title: "OpenAI 发布 Voyager 计划并推出 GPT-Ada 模型",
          url: "https://openai.com/index/voyager",
          sourceId: "aihot",
          group: "ai-news",
          heatScore: 0,
          publishedAt: "2026-12-21T14:00:00.000Z",
        }),
        makeFeedItem({
          id: "voyager-openai-blog",
          title: "OpenAI Voyager research preview",
          url: "https://openai.com/index/voyager",
          sourceId: "openai-news",
          group: "official",
          heatScore: null,
          publishedAt: "2026-12-21T14:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-21", [
        makeFeedItem({
          id: "voyager-youtube",
          title: "OpenAI Voyager research preview",
          url: "https://www.youtube.com/watch?v=k6k-l4MAPCg",
          sourceId: "yt-openai",
          group: "official",
          heatScore: null,
          publishedAt: "2026-12-21T14:10:11.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  assert.equal(voyagerBoard.clusterCount, 1);
  assert.equal(voyagerBoard.entries.length, 1);
  const voyagerEntry = voyagerBoard.entries[0];
  assert.equal(voyagerEntry.id, "voyager-aihot");
  assert.equal(voyagerEntry.sourceId, "aihot");
  assert.equal(voyagerEntry.sourceCount, 2); // aihot + openai（官网与 YouTube 同厂商算 1 家）
  assert.equal(voyagerEntry.relatedTotal, 1);
  assert.equal(voyagerEntry.mergedCount, 3);
  assert.equal(voyagerEntry.daysOn, 2);
  // 0 热度 + 10 共现 + 0 持续 + 10 首发（簇内含官方动态与非官方分组，leader 非官方也计）+ 10 时效 = 30
  assert.equal(voyagerEntry.focusScore, 30);
  assert.deepEqual(voyagerEntry.reasons, ["multi-source", "official-first", "fresh"]);
  assert.equal(voyagerEntry.related.length, 1);
  assert.deepEqual(voyagerEntry.related[0], {
    sourceId: "yt-openai",
    orgId: "openai",
    title: "OpenAI Voyager research preview",
    url: "https://www.youtube.com/watch?v=k6k-l4MAPCg",
    group: "official",
  });
});

test("buildFocusBoard：github 组不参与标题合并（标题相同也不行）", () => {
  const githubBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "github-merge-a",
          title: "owner alpha repo",
          url: "https://github.com/owner/alpha",
          sourceId: "github-trending",
          group: "github",
          heatScore: 100,
          publishedAt: null,
        }),
        makeFeedItem({
          id: "github-merge-b",
          title: "owner alpha repo",
          url: "https://github.com/owner/alpha-fork",
          sourceId: "hotrepo",
          group: "github",
          heatScore: 80,
          publishedAt: null,
        }),
        // github 与非 github 同题也不合并
        makeFeedItem({
          id: "github-merge-news",
          title: "owner alpha repo",
          url: "https://example.com/github-merge-news",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 90,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(githubBoard.clusterCount, 3);
  assert.equal(githubBoard.entries.length, 3);
  assert.equal(entryById(githubBoard, "github-merge-a").sourceCount, 1);
  assert.equal(entryById(githubBoard, "github-merge-b").sourceCount, 1);
  assert.equal(entryById(githubBoard, "github-merge-news").sourceCount, 1);
});

test("buildFocusBoard：同厂商官网与 YouTube 算 1 家；跨机构 matchedSources 计入来源；跨机构合并 leader 优先非 YouTube", () => {
  // matchedSources 指向同厂商的 YouTube：机构去重后仍算 1 家，无 related
  const sameVendorBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "openai-blog-only",
          title: "OpenAI vendor post",
          url: "https://openai.com/vendor-post",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          matchedSources: ["yt-openai"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const vendorEntry = entryById(sameVendorBoard, "openai-blog-only");
  assert.equal(vendorEntry.sourceCount, 1);
  assert.equal(vendorEntry.relatedTotal, 0);
  assert.deepEqual(vendorEntry.related, []);
  assert.equal(vendorEntry.focusScore, 40);
  assert.deepEqual(vendorEntry.reasons, ["fresh"]);

  // matchedSources 来自其他机构则计入 sourceCount，且以仅同链接收录（title/url/group 为 null）出现在 related
  const crossOrgMatchedBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "matched-other-org",
          title: "OpenAI vendor post cross",
          url: "https://openai.com/vendor-post-cross",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          matchedSources: ["hacker-news"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const matchedEntry = entryById(crossOrgMatchedBoard, "matched-other-org");
  assert.equal(matchedEntry.sourceCount, 2);
  assert.equal(matchedEntry.relatedTotal, 1);
  assert.deepEqual(matchedEntry.related, [
    {
      sourceId: "hacker-news",
      orgId: "hacker-news",
      title: null,
      url: null,
      group: null,
    },
  ]);
  assert.equal(matchedEntry.focusScore, 50);
  assert.deepEqual(matchedEntry.reasons, ["multi-source", "fresh"]);

  // 跨机构合并（YouTube 机构 openai vs hacker-news）：leader 优先非 YouTube，即使 YouTube 更新
  const leaderBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "yt-video",
          title: "alpha beta gamma",
          url: "https://www.youtube.com/watch?v=abcdefghijk",
          sourceId: "yt-openai",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "hn-story",
          title: "alpha beta gamma delta",
          url: "https://example.com/hn-story",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 50,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(leaderBoard.clusterCount, 1);
  const leaderEntry = leaderBoard.entries[0];
  assert.equal(leaderEntry.id, "hn-story");
  assert.equal(leaderEntry.sourceId, "hacker-news");
  assert.equal(leaderEntry.sourceCount, 2);
  assert.equal(leaderEntry.relatedTotal, 1);
  // A4：簇内含 official 与非 official 分组，leader 虽非官方也计首发 10 分
  assert.equal(leaderEntry.focusScore, 60); // 30 热度 + 10 共现 + 10 首发 + 10 时效
  assert.deepEqual(leaderEntry.reasons, ["multi-source", "official-first", "fresh"]);
  assert.deepEqual(leaderEntry.related, [
    {
      sourceId: "yt-openai",
      orgId: "openai",
      title: "alpha beta gamma",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
      group: "official",
    },
  ]);
});

test("buildFocusBoard：并查集传递闭包（A~B、B~C 合并，A~C 相似度不足也同簇）", () => {
  const titleA = "alpha beta gamma";
  const titleB = "alpha beta gamma delta";
  const titleC = "alpha beta gamma delta epsilon zeta";
  assert.ok(titleSimilarity(tokenizeTitle(titleA), tokenizeTitle(titleB)) >= 0.6);
  assert.ok(titleSimilarity(tokenizeTitle(titleB), tokenizeTitle(titleC)) >= 0.6);
  assert.ok(titleSimilarity(tokenizeTitle(titleA), tokenizeTitle(titleC)) < 0.6);

  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "trans-a",
          title: titleA,
          url: "https://example.com/trans-a",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "trans-b",
          title: titleB,
          url: "https://example.com/trans-b",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "trans-c",
          title: titleC,
          url: "https://example.com/trans-c",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.clusterCount, 1);
  assert.equal(board.entries.length, 1);
  assert.equal(board.entries[0].sourceCount, 3);
  assert.equal(board.entries[0].mergedCount, 3);
});

test("buildFocusBoard：数字冲突 2025 vs 2026、5 个 vs 6 个不合并", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "year-2025",
          title: "OpenAI 2025 年度回顾",
          url: "https://example.com/year-2025",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "year-2026",
          title: "OpenAI 2026 年度回顾",
          url: "https://example.com/year-2026",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "count-5",
          title: "Claude 发布 5 个新模型",
          url: "https://example.com/count-5",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "count-6",
          title: "Claude 发布 6 个新模型",
          url: "https://example.com/count-6",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.clusterCount, 4);
  assert.equal(board.entries.length, 4);
  assert.equal(board.entries.some((entry) => entry.sourceCount > 1), false);
});

test("buildFocusBoard：发布时间相差超过 3 天不合并（即使标题相同）", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-16", [
        makeFeedItem({
          id: "far-old",
          title: "alpha beta gamma",
          url: "https://example.com/far-old",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-16T09:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "far-new",
          title: "alpha beta gamma",
          url: "https://example.com/far-new",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  assert.equal(board.clusterCount, 2);
  assert.equal(board.entries.length, 2);
});

test("buildFocusBoard：高频 token（> 200 篇 unit 共享）仍参与合并（相对文档频率阈值）", () => {
  const distractorItems: FeedItem[] = Array.from({ length: 205 }, (_, index) =>
    makeFeedItem({
      id: `distractor-${index}`,
      title: `claude opus alpha filler${String(index).padStart(3, "0")}`,
      url: `https://example.com/distractor-${index}`,
      sourceId: "aihot",
      heatScore: null,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  );
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        ...distractorItems,
        makeFeedItem({
          id: "target-a",
          title: "claude opus alpha",
          url: "https://example.com/target-a",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "target-b",
          title: "claude opus alpha",
          url: "https://example.com/target-b",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  // claude / opus / alpha 各出现在 207 个 unit 中（旧上限 200 会跳过这些 posting，导致无法合并）
  assert.equal(board.clusterCount, 1);
  assert.equal(board.entries.length, 1);
  assert.equal(board.entries[0].id, "target-a");
  assert.equal(board.entries[0].mergedCount, 207);
  assert.equal(board.entries[0].sourceCount, 3);
});

test("buildFocusBoard / buildFocusBoards：同输入两次调用 deepEqual（确定性，含 generatedAt）", () => {
  const archives: FocusArchive[] = [
    makeArchive("2026-12-19", [
      makeFeedItem({
        id: "det-1",
        title: "alpha beta gamma",
        url: "https://example.com/det-1",
        sourceId: "hacker-news",
        heatScore: 100,
        matchedSources: ["techmeme"],
        publishedAt: "2026-12-19T08:00:00.000Z",
      }),
      makeFeedItem({
        id: "det-2",
        title: "alpha beta gamma delta epsilon",
        url: "https://example.com/det-2",
        sourceId: "aihot",
        heatScore: 60,
        publishedAt: "2026-12-19T09:00:00.000Z",
      }),
    ]),
    makeArchive(
      "2026-12-20",
      [
        makeFeedItem({
          id: "det-3",
          title: "det other story",
          url: "https://openai.com/det-3",
          sourceId: "openai-news",
          group: "official",
          matchedSources: ["yt-openai"],
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ],
      "2026-12-20T12:00:00.000Z",
    ),
  ];
  const firstWeekly = buildFocusBoard(archives, "weekly");
  const secondWeekly = buildFocusBoard(archives, "weekly");
  assert.deepEqual(firstWeekly, secondWeekly);
  // det-1 / det-2 合并为 1 条（≥ 30）；det-3 无热度且同厂商仅 1 家，10 分不足门槛不入选
  assert.equal(firstWeekly.entries.length, 1);

  const firstBoards = buildFocusBoards(archives);
  const secondBoards = buildFocusBoards(archives);
  assert.deepEqual(firstBoards, secondBoards);
  assert.deepEqual(Object.keys(firstBoards).sort(), ["daily", "monthly", "weekly"]);
  assert.equal(firstBoards.daily.anchorDate, "2026-12-20");
  assert.equal(firstBoards.weekly.days.length, 2);
  assert.equal(firstBoards.monthly.days.length, 2);
  // 只导出常量口径不变
  assert.deepEqual(FOCUS_WINDOW_DAYS, { daily: 1, weekly: 7, monthly: 30 });
  assert.deepEqual(FOCUS_BOARD_SIZE, { daily: 8, weekly: 10, monthly: 12 });
});

test("buildFocusBoard：sourceGroupById 让 matchedSources 按真实分组计入 groups（首发 +10 / official-first）", () => {
  const archive = makeArchive("2026-12-20", [
    makeFeedItem({
      id: "matched-official-leader",
      title: "alpha beta gamma delta",
      url: "https://example.com/matched-official-leader",
      sourceId: "hacker-news",
      group: "ai-news",
      heatScore: 90,
      matchedSources: ["yt-openai"],
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ]);
  // 未注入分组：回退厂商表归一（sourceCount 仍为 2），但 groups 只有 ai-news → 不计首发
  const withoutGroup = buildFocusBoard([archive], "daily");
  const plainEntry = entryById(withoutGroup, "matched-official-leader");
  assert.equal(plainEntry.sourceCount, 2);
  assert.equal(plainEntry.focusScore, 74); // 54 热度 + 10 共现 + 10 时效
  assert.deepEqual(plainEntry.reasons, ["multi-source", "fresh"]);

  // 注入真实分组：主条目非 official，但 matchedSources 含 official → groups 含 official、首发 +10
  const withGroup = buildFocusBoard([archive], "daily", {
    sourceGroupById: { "yt-openai": "official" },
  });
  const groupedEntry = entryById(withGroup, "matched-official-leader");
  assert.equal(groupedEntry.sourceCount, 2);
  assert.equal(groupedEntry.focusScore, 84); // 54 热度 + 10 共现 + 10 首发 + 10 时效
  assert.deepEqual(groupedEntry.reasons, ["multi-source", "official-first", "fresh"]);
});

test("buildFocusBoard：matchedSources 经 sourceGroupById 归入 github 时不参与标题合并", () => {
  const archive = makeArchive("2026-12-20", [
    makeFeedItem({
      id: "github-matched-a",
      title: "alpha beta gamma",
      url: "https://example.com/github-matched-a",
      sourceId: "hacker-news",
      group: "ai-news",
      heatScore: 50,
      matchedSources: ["github-ai-ml"],
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "github-matched-b",
      title: "alpha beta gamma delta",
      url: "https://example.com/github-matched-b",
      sourceId: "techmeme",
      group: "ai-news",
      heatScore: 50,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ]);
  // 未注入分组：两个 unit 都不含 github → 标题相似可合并
  const withoutGroup = buildFocusBoard([archive], "daily");
  assert.equal(withoutGroup.clusterCount, 1);

  // 注入分组：matchedSources 的 github-ai-ml 写入 groups → github 守卫阻止合并
  const withGroup = buildFocusBoard([archive], "daily", {
    sourceGroupById: { "github-ai-ml": "github" },
  });
  assert.equal(withGroup.clusterCount, 2);
  assert.deepEqual(
    withGroup.entries.map((entry) => entry.id).sort(),
    ["github-matched-a", "github-matched-b"],
  );
});

test("buildFocusBoard：标题尾部出版方后缀（- TechCrunch / | The Verge）剥离后聚为一簇", () => {
  const titleA = "OpenAI GPT-6 agent toolkit review - TechCrunch";
  const titleB = "OpenAI GPT-6 agent toolkit benchmark | The Verge";
  // 不剥后缀时 Jaccard 仅 4/8 = 0.5（containment 4/6 ≈ 0.667 < 0.85）→ 不会合并
  assert.ok(titleSimilarity(tokenizeTitle(titleA), tokenizeTitle(titleB)) < 0.6);
  // 剥后缀后 4/6 ≈ 0.667 ≥ 0.6 → 合并
  const strippedSimilarity = titleSimilarity(
    tokenizeTitle(stripPublisherSuffix(titleA)),
    tokenizeTitle(stripPublisherSuffix(titleB)),
  );
  assert.ok(strippedSimilarity >= 0.6);

  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "suffix-techcrunch",
          title: titleA,
          url: "https://techcrunch.com/2026/12/20/openai-gpt-6-toolkit",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "suffix-verge",
          title: titleB,
          url: "https://www.theverge.com/2026/12/20/openai-gpt-6-toolkit",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.clusterCount, 1);
  assert.equal(board.entries.length, 1);
  const entry = entryById(board, "suffix-techcrunch"); // 同分时 publishedAt 更新者为 leader
  assert.equal(entry.sourceCount, 2);
  assert.equal(entry.mergedCount, 2);
  assert.equal(entry.focusScore, 50); // 30 热度 + 10 共现 + 10 时效
  assert.deepEqual(entry.reasons, ["multi-source", "fresh"]);
  assert.equal(entry.related.length, 1);
  assert.equal(entry.related[0].title, titleB); // 展示标题保留原始后缀，不被剥离
});

test("buildFocusBoard：极短标题（总 token < 3）不参与聚类，同名不同事件不误并", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "short-openai-a",
          title: "OpenAI",
          url: "https://example.com/short-openai-a",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "short-openai-b",
          title: "OpenAI",
          url: "https://example.com/short-openai-b",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
        makeFeedItem({
          id: "short-gemini-a",
          title: "Gemini Helium",
          url: "https://example.com/short-gemini-a",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "short-gemini-b",
          title: "Gemini Helium来了！",
          url: "https://example.com/short-gemini-b",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.clusterCount, 4);
  assert.equal(board.entries.length, 4);
  assert.equal(board.entries.some((entry) => entry.sourceCount > 1), false);
  assert.deepEqual(
    board.entries.map((entry) => entry.id).sort(),
    ["short-gemini-a", "short-gemini-b", "short-openai-a", "short-openai-b"],
  );
});
