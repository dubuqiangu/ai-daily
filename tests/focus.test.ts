import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
import { loadFocusBoards } from "../src/lib/focus-archives.ts";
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

function makeArchive(date: string, items: FeedItem[]): FocusArchive {
  return { date, items };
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

test("titleSimilarity：三路取最大、版本冲突守卫、短标题走合并集路径", () => {
  // 中英混排 Opus：ASCII 路径 4/4 = 1
  const opusChinese = tokenizeTitle("Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6");
  const opusEnglish = tokenizeTitle("Anthropic launches Claude Opus 5.6 and Sonnet 5.6");
  assert.equal(titleSimilarity(opusChinese, opusEnglish), 1);

  // 合并集路径：短标题（ascii 只有 2 个词）不走 ASCII 路径，但合并集 2/3 ≈ 0.667
  const helium = tokenizeTitle("Gemini Helium");
  const heliumCn = tokenizeTitle("Gemini Helium来了！");
  assert.equal(titleSimilarity(helium, heliumCn), 2 / 3);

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
  // 一方有数字另一方没有 → 不拦截
  assert.equal(
    titleSimilarity(
      tokenizeTitle("GPT-5 benchmark results"),
      tokenizeTitle("GPT benchmark results"),
    ),
    1,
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

test("sourceOrgId：official 组按厂商归一，其余组与未知 id 回退 sourceId", () => {
  assert.equal(sourceOrgId("openai-news", "official"), "openai");
  assert.equal(sourceOrgId("yt-openai", "official"), "openai");
  assert.equal(sourceOrgId("x-openai", "official"), "openai");
  assert.equal(sourceOrgId("google-ai-blog", "official"), "google");
  assert.equal(sourceOrgId("yt-deepmind", "official"), "google");
  assert.equal(sourceOrgId("weibo-moonshot", "official"), "moonshot");
  assert.equal(sourceOrgId("bili-moonshot", "official"), "moonshot");
  assert.equal(sourceOrgId("meta-newsroom", "official"), "meta-newsroom");
  assert.equal(sourceOrgId("unknown-official-source", "official"), "unknown-official-source");
  assert.equal(sourceOrgId("hacker-news", "ai-news"), "hacker-news");
});

test("buildFocusBoard：同 URL 跨源合并，matchedSources 计入来源与机构，leader 取最高 heatScore", () => {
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
  assert.equal(entry.daysOn, 1);
  assert.equal(entry.scoredDays, 1);
  assert.equal(entry.mergedCount, 2);
  // 60（热度）+ 20（共现，3 家机构）+ 0（daily 无持续）+ 0（首发）+ 10（时效）= 90
  assert.equal(entry.focusScore, 90);
  assert.deepEqual(entry.reasons, ["multi-source", "top-of-source", "fresh"]);
  assert.deepEqual(entry.related, []);
});

test("buildFocusBoard：标题 Jaccard 0.6 合并、0.4 不合并，threshold 可覆盖", () => {
  const archives = [
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "cluster-a",
        title: "alpha beta gamma",
        url: "https://example.com/a",
        sourceId: "hacker-news",
        publishedAt: "2026-12-20T00:00:00.000Z",
      }),
      makeFeedItem({
        id: "cluster-b",
        title: "alpha beta gamma delta epsilon",
        url: "https://example.com/b",
        sourceId: "techmeme",
        publishedAt: "2026-12-20T06:00:00.000Z",
      }),
      makeFeedItem({
        id: "cluster-c",
        title: "alpha beta zeta eta theta iota",
        url: "https://example.com/c",
        sourceId: "aihot",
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
  assert.equal(merged.mergedCount, 2);
  assert.equal(merged.focusScore, 20); // 0 + 10 共现 + 10 时效
  assert.deepEqual(merged.reasons, ["multi-source", "fresh"]);
  assert.deepEqual(merged.related, [
    {
      sourceId: "hacker-news",
      title: "alpha beta gamma",
      url: "https://example.com/a",
      group: "ai-news",
    },
  ]);
  const solo = entryById(board, "cluster-c");
  assert.equal(solo.focusScore, 10);
  assert.deepEqual(solo.reasons, ["fresh"]);

  // 2/5 = 0.4：默认不合并，阈值降到 0.4 才合并
  const boundaryArchives = [
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "pair-a",
        title: "alpha beta gamma",
        url: "https://example.com/pair-a",
        sourceId: "hacker-news",
      }),
      makeFeedItem({
        id: "pair-b",
        title: "alpha beta delta epsilon",
        url: "https://example.com/pair-b",
        sourceId: "techmeme",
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
  // 同一来源（aihot）不同天发的同一事件近重复标题：允许合并
  const sameSourceBoard = buildFocusBoard(
    [
      makeArchive("2026-12-19", [
        makeFeedItem({
          id: "same-source-a",
          title: "Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6",
          url: "https://example.com/same-source-a",
          sourceId: "aihot",
          publishedAt: "2026-12-19T08:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "same-source-b",
          title: "Anthropic 发布 Claude Opus 5.6 和 Sonnet 5.6，智能成本大幅下降",
          url: "https://example.com/same-source-b",
          sourceId: "aihot",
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
  assert.equal(sameSourceEntry.mergedCount, 2);
  assert.equal(sameSourceEntry.daysOn, 2);
  assert.equal(sameSourceEntry.focusScore, 14); // 0 + 0 + 4（持续）+ 0 + 10（时效）
  assert.deepEqual(sameSourceEntry.reasons, ["fresh"]);
  assert.deepEqual(sameSourceEntry.related, [
    {
      sourceId: "aihot",
      title: "Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6",
      url: "https://example.com/same-source-a",
      group: "ai-news",
    },
  ]);

  // 同厂商官网 + YouTube 同题：合并为 1 条，sourceCount 仍为 1（同厂商算 1 家），leader 非 YouTube，related 含 YouTube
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
  assert.equal(vendorMergeEntry.mergedCount, 2);
  assert.equal(vendorMergeEntry.focusScore, 40); // 30（热度）+ 0（同厂商 1 家）+ 0 + 0 + 10（时效）
  assert.deepEqual(vendorMergeEntry.reasons, ["fresh"]);
  assert.deepEqual(vendorMergeEntry.related, [
    {
      sourceId: "yt-openai",
      title: "alpha beta gamma",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
      group: "official",
    },
  ]);
});

test("buildFocusBoard：中英混排 Opus 标题合并、纯 CJK bigram 路径合并、版本冲突不合并、短标题合并", () => {
  // 中英混排 Opus 5.6（aihot 中文 + techpresso 英文）：ASCII 路径 4/4 合并
  const opusBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "opus-cn",
          title: "Anthropic 发布 Claude Opus 5.6 与 Sonnet 5.6",
          url: "https://example.com/opus-cn",
          sourceId: "aihot",
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "opus-en",
          title: "Anthropic launches Claude Opus 5.6 and Sonnet 5.6",
          url: "https://example.com/opus-en",
          sourceId: "techpresso",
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
  assert.equal(opusEntry.focusScore, 20);
  assert.deepEqual(opusEntry.reasons, ["multi-source", "fresh"]);
  assert.equal(opusEntry.related[0].sourceId, "techpresso");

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
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "cjk-upgrade",
          title: "谷歌发布新一代视频生成模型升级版",
          url: "https://example.com/cjk-upgrade",
          sourceId: "aibase",
          group: "cn",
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
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "version-57",
          title: "Claude Opus 5.7 benchmark results",
          url: "https://example.com/version-57",
          sourceId: "techmeme",
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(versionBoard.clusterCount, 2);
  assert.equal(versionBoard.entries.length, 2);

  // 短标题（ascii 只有 2 个词）：Gemini Helium vs Gemini Helium来了！走合并集路径 2/3 合并
  const shortTitleBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "helium-en",
          title: "Gemini Helium",
          url: "https://blog.google/technology/gemini-helium",
          sourceId: "hacker-news",
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "helium-cn",
          title: "Gemini Helium来了！",
          url: "https://example.com/helium-cn",
          sourceId: "jiqizhixin",
          group: "cn",
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(shortTitleBoard.clusterCount, 1);
  assert.equal(shortTitleBoard.entries[0].sourceCount, 2);
});

test("buildFocusBoard：URL 单元内非 leader 标题也能命中合并（同厂商官网博客 + YouTube 同题合 1 条）", () => {
  const voyagerBoard = buildFocusBoard(
    [
      makeArchive("2026-12-21", [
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
          title: "Introducing OpenAI Voyager",
          url: "https://openai.com/index/voyager",
          sourceId: "openai-news",
          group: "official",
          heatScore: null,
          publishedAt: "2026-12-21T14:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-25", [
        makeFeedItem({
          id: "voyager-youtube",
          title: "Introducing OpenAI Voyager",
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
  assert.equal(voyagerEntry.mergedCount, 3);
  assert.equal(voyagerEntry.related.length, 1);
  assert.equal(voyagerEntry.related[0].sourceId, "yt-openai");
  assert.equal(voyagerEntry.related[0].url, "https://www.youtube.com/watch?v=k6k-l4MAPCg");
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

test("buildFocusBoard：同厂商官网与 YouTube 算 1 家；跨机构合并时 leader 优先非 YouTube", () => {
  // matchedSources 指向同厂商的 YouTube / X：机构去重后仍算 1 家
  const sameVendorBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "openai-blog-only",
          title: "OpenAI vendor post",
          url: "https://openai.com/vendor-post",
          sourceId: "openai-news",
          group: "official",
          matchedSources: ["yt-openai", "x-openai"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const vendorEntry = entryById(sameVendorBoard, "openai-blog-only");
  assert.equal(vendorEntry.sourceCount, 1);
  assert.equal(vendorEntry.focusScore, 10);
  assert.deepEqual(vendorEntry.reasons, ["fresh"]);

  // matchedSources 来自其他机构则计入 sourceCount
  const crossOrgMatchedBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "matched-other-org",
          title: "OpenAI vendor post cross",
          url: "https://openai.com/vendor-post-cross",
          sourceId: "openai-news",
          group: "official",
          matchedSources: ["hacker-news"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const matchedEntry = entryById(crossOrgMatchedBoard, "matched-other-org");
  assert.equal(matchedEntry.sourceCount, 2);
  assert.equal(matchedEntry.focusScore, 20);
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
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "hn-story",
          title: "alpha beta gamma delta",
          url: "https://example.com/hn-story",
          sourceId: "hacker-news",
          group: "ai-news",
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
  assert.equal(leaderEntry.focusScore, 20);
  assert.deepEqual(leaderEntry.reasons, ["multi-source", "fresh"]);
  assert.deepEqual(leaderEntry.related, [
    {
      sourceId: "yt-openai",
      title: "alpha beta gamma",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
      group: "official",
    },
  ]);
});

test("buildFocusBoard：五类分值精确构造（热度 / 共现 / 持续 / 首发 / 时效）", () => {
  // 热度 + 首发来源（top-of-source）+ 时效：github 无 publishedAt 视为新鲜
  const githubBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "github-top",
          title: "repo alpha one",
          url: "https://github.com/example/repo-one",
          sourceId: "github-trending",
          group: "github",
          heatScore: 100,
          publishedAt: null,
        }),
      ]),
    ],
    "daily",
  );
  const githubEntry = entryById(githubBoard, "github-top");
  assert.equal(githubEntry.heatScore, 100);
  assert.equal(githubEntry.publishedAt, null);
  assert.equal(githubEntry.focusScore, 70); // 60 + 0 + 0 + 0 + 10
  assert.deepEqual(githubEntry.reasons, ["top-of-source", "fresh"]);

  // 热度 + 共现 + 时效
  const cooccurrenceBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "cooccurrence-item",
          title: "cooccurrence story",
          url: "https://example.com/cooccurrence",
          sourceId: "hacker-news",
          heatScore: 80,
          matchedSources: ["techmeme"],
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const cooccurrenceEntry = entryById(cooccurrenceBoard, "cooccurrence-item");
  assert.equal(cooccurrenceEntry.sourceCount, 2);
  assert.equal(cooccurrenceEntry.focusScore, 68); // 48 + 10 + 0 + 0 + 10
  assert.deepEqual(cooccurrenceEntry.reasons, ["multi-source", "fresh"]);

  // 持续（weekly，从未计分但出现 3 天）：8 分 + 时效 10 = 18
  const persistentUnscoredBoard = buildFocusBoard(
    [
      makeArchive("2026-12-18", [
        makeFeedItem({
          id: "persist-unscored-d1",
          title: "persistent unscored story",
          url: "https://example.com/persist-unscored",
          sourceId: "aihot",
          heatScore: null,
          publishedAt: null,
        }),
      ]),
      makeArchive("2026-12-19", [
        makeFeedItem({
          id: "persist-unscored-d2",
          title: "persistent unscored story",
          url: "https://example.com/persist-unscored",
          sourceId: "aihot",
          heatScore: null,
          publishedAt: null,
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "persist-unscored-d3",
          title: "persistent unscored story",
          url: "https://example.com/persist-unscored",
          sourceId: "aihot",
          heatScore: null,
          publishedAt: null,
        }),
      ]),
    ],
    "weekly",
  );
  const persistentUnscoredEntry = entryById(persistentUnscoredBoard, "persist-unscored-d1");
  assert.equal(persistentUnscoredEntry.daysOn, 3);
  assert.equal(persistentUnscoredEntry.scoredDays, 0);
  assert.equal(persistentUnscoredEntry.mergedCount, 3);
  assert.equal(persistentUnscoredEntry.focusScore, 18); // 0 + 0 + 8 + 0 + 10
  assert.deepEqual(persistentUnscoredEntry.reasons, ["persistent", "fresh"]);

  // 持续（weekly，计分 2 天）：热度 30 + 持续 4 + 时效 10 = 44
  const persistentScoredBoard = buildFocusBoard(
    [
      makeArchive("2026-12-19", [
        makeFeedItem({
          id: "persist-scored-d1",
          title: "persistent scored story",
          url: "https://example.com/persist-scored",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "persist-scored-d2",
          title: "persistent scored story",
          url: "https://example.com/persist-scored",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  const persistentScoredEntry = entryById(persistentScoredBoard, "persist-scored-d1");
  assert.equal(persistentScoredEntry.daysOn, 2);
  assert.equal(persistentScoredEntry.scoredDays, 2);
  assert.equal(persistentScoredEntry.heatScore, 50);
  assert.equal(persistentScoredEntry.focusScore, 44); // 30 + 0 + 4 + 0 + 10
  assert.deepEqual(persistentScoredEntry.reasons, ["persistent", "fresh"]);

  // 首发（official-first）：official leader + 簇内含非 official 组条目
  const officialFirstBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "official-first-blog",
          title: "alpha beta gamma delta",
          url: "https://openai.com/official-first",
          sourceId: "openai-news",
          group: "official",
          summary: "官方博客摘要",
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
        makeFeedItem({
          id: "official-first-hn",
          title: "alpha beta gamma",
          url: "https://example.com/official-first-hn",
          sourceId: "hacker-news",
          group: "ai-news",
          summary: null,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const officialFirstEntry = entryById(officialFirstBoard, "official-first-blog");
  assert.equal(officialFirstEntry.group, "official");
  assert.equal(officialFirstEntry.sourceCount, 2);
  assert.equal(officialFirstEntry.focusScore, 30); // 0 + 10 + 0 + 10 + 10
  assert.deepEqual(officialFirstEntry.reasons, ["multi-source", "official-first", "fresh"]);
  assert.equal(officialFirstEntry.related.length, 1);

  // monthly：时效恒为 0，且 1 天不触发持续
  const monthlyBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "monthly-scored",
          title: "monthly scored story",
          url: "https://example.com/monthly-scored",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
    ],
    "monthly",
  );
  const monthlyEntry = entryById(monthlyBoard, "monthly-scored");
  assert.equal(monthlyEntry.focusScore, 30); // 30 + 0 + 0 + 0 + 0
  assert.deepEqual(monthlyEntry.reasons, []);

  // 时效衰减：weekly 发布 3 天前 → 10 - 3 * ceil((72-24)/24) = 4
  const staleBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "stale-item",
          title: "stale story",
          url: "https://example.com/stale",
          sourceId: "hacker-news",
          heatScore: null,
          publishedAt: "2026-12-17T23:59:59.999Z",
        }),
      ]),
    ],
    "weekly",
  );
  const staleEntry = entryById(staleBoard, "stale-item");
  assert.equal(staleEntry.focusScore, 4);
  assert.deepEqual(staleEntry.reasons, []);
});

test("buildFocusBoard：daily 过滤 official/newsletter/cn 的 48h 外与无时间条目，保留无 publishedAt 的 github", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "keep-github-no-time",
          title: "keep github no time",
          url: "https://github.com/example/keep-github",
          sourceId: "github-trending",
          group: "github",
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-news-no-time",
          title: "keep news no time",
          url: "https://example.com/keep-news",
          sourceId: "hacker-news",
          group: "ai-news",
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-papers-no-time",
          title: "keep papers no time",
          url: "https://example.com/keep-papers",
          sourceId: "arxiv",
          group: "papers",
          publishedAt: null,
        }),
        makeFeedItem({
          id: "drop-official-stale",
          title: "drop official stale",
          url: "https://example.com/drop-official-stale",
          sourceId: "openai-news",
          group: "official",
          publishedAt: "2026-12-17T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "drop-official-no-time",
          title: "drop official no time",
          url: "https://example.com/drop-official-no-time",
          sourceId: "openai-news",
          group: "official",
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-newsletter-boundary",
          title: "keep newsletter boundary",
          url: "https://example.com/keep-newsletter",
          sourceId: "tldr-ai",
          group: "newsletter",
          publishedAt: "2026-12-18T23:59:59.999Z", // 距 anchorEnd 正好 48h
        }),
        makeFeedItem({
          id: "drop-cn-stale",
          title: "drop cn stale",
          url: "https://example.com/drop-cn-stale",
          sourceId: "jiqizhixin",
          group: "cn",
          publishedAt: "2026-12-18T23:59:59.000Z", // 超过 48h 0.999s
        }),
        makeFeedItem({
          id: "keep-cn-fresh",
          title: "keep cn fresh",
          url: "https://example.com/keep-cn",
          sourceId: "jiqizhixin",
          group: "cn",
          publishedAt: "2026-12-19T00:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.anchorDate, "2026-12-20");
  assert.deepEqual(board.days, ["2026-12-20"]);
  assert.equal(board.candidateCount, 5);
  const entryIds = board.entries.map((entry) => entry.id).sort();
  assert.deepEqual(entryIds, [
    "keep-cn-fresh",
    "keep-github-no-time",
    "keep-news-no-time",
    "keep-newsletter-boundary",
    "keep-papers-no-time",
  ]);
});

test("buildFocusBoard：weekly 7 天 / monthly 30 天窗口与 anchor 选择；非法 anchor 返回空榜", () => {
  const dates = [
    "2026-11-20", // monthly anchor - 30，排除
    "2026-11-25", // monthly 纳入
    "2026-11-26", // monthly 纳入
    "2026-12-13", // weekly anchor - 7 排除、monthly 纳入
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20", // 最新归档 = 锚点
  ];
  const archives = dates.map((date, index) =>
    makeArchive(date, [
      makeFeedItem({
        id: `window-item-${String(index).padStart(2, "0")}`,
        title: `window item ${String.fromCharCode(97 + index)}`,
        url: `https://github.com/example/window-${index}`,
        sourceId: "github-trending",
        group: "github",
        publishedAt: null,
      }),
    ]),
  );

  const daily = buildFocusBoard(archives, "daily");
  assert.equal(daily.anchorDate, "2026-12-20");
  assert.deepEqual(daily.days, ["2026-12-20"]);
  assert.equal(daily.candidateCount, 1);

  const weekly = buildFocusBoard(archives, "weekly");
  assert.equal(weekly.anchorDate, "2026-12-20");
  assert.deepEqual(weekly.days, [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20",
  ]);
  assert.equal(weekly.candidateCount, 7);
  assert.equal(weekly.entries.length, 7);

  const monthly = buildFocusBoard(archives, "monthly");
  assert.equal(monthly.anchorDate, "2026-12-20");
  assert.equal(monthly.days[0], "2026-11-25");
  assert.equal(monthly.days.at(-1), "2026-12-20");
  assert.equal(monthly.days.length, 10);
  assert.equal(monthly.candidateCount, 10);
  assert.equal(monthly.entries.length, 10);

  const anchoredDaily = buildFocusBoard(archives, "daily", { anchorDate: "2026-12-19" });
  assert.equal(anchoredDaily.anchorDate, "2026-12-19");
  assert.deepEqual(anchoredDaily.days, ["2026-12-19"]);
  assert.equal(anchoredDaily.candidateCount, 1);

  assert.deepEqual(buildFocusBoard(archives, "daily", { anchorDate: "2026-02-31" }), {
    period: "daily",
    windowDays: FOCUS_WINDOW_DAYS.daily,
    anchorDate: "",
    days: [],
    entries: [],
    candidateCount: 0,
    clusterCount: 0,
  });
});

test("buildFocusBoard：空归档与非法日期归档返回空榜；常量口径正确", () => {
  const expectedDailyEmpty = {
    period: "daily",
    windowDays: 1,
    anchorDate: "",
    days: [],
    entries: [],
    candidateCount: 0,
    clusterCount: 0,
  };
  assert.deepEqual(buildFocusBoard([], "daily"), expectedDailyEmpty);
  assert.deepEqual(
    buildFocusBoard(
      [
        makeArchive("2026-02-31", [makeFeedItem()]),
        makeArchive("not-a-date", [makeFeedItem()]),
      ],
      "daily",
    ),
    expectedDailyEmpty,
  );
  assert.deepEqual(FOCUS_WINDOW_DAYS, { daily: 1, weekly: 7, monthly: 30 });
  assert.deepEqual(FOCUS_BOARD_SIZE, { daily: 8, weekly: 10, monthly: 12 });

  const boards = buildFocusBoards([]);
  assert.equal(boards.daily.period, "daily");
  assert.equal(boards.daily.windowDays, 1);
  assert.equal(boards.weekly.period, "weekly");
  assert.equal(boards.weekly.windowDays, 7);
  assert.equal(boards.monthly.period, "monthly");
  assert.equal(boards.monthly.windowDays, 30);
  assert.equal(boards.monthly.entries.length, 0);
});

test("buildFocusBoard：每组保底 1 条", () => {
  const items: FeedItem[] = [
    ...Array.from({ length: 5 }, (_, index) =>
      makeFeedItem({
        id: `github-${index}`,
        title: `repo github item ${String.fromCharCode(97 + index)}`,
        url: `https://github.com/example/repo-${index}`,
        sourceId: "github-trending",
        group: "github",
        heatScore: 100 - index,
        publishedAt: null,
      }),
    ),
    makeFeedItem({
      id: "news-one",
      title: "news item alpha",
      url: "https://example.com/news-one",
      sourceId: "hacker-news",
      group: "ai-news",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "official-one",
      title: "official item beta",
      url: "https://openai.com/official-one",
      sourceId: "openai-news",
      group: "official",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "papers-one",
      title: "papers item gamma",
      url: "https://example.com/papers-one",
      sourceId: "arxiv",
      group: "papers",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "newsletter-one",
      title: "newsletter item delta",
      url: "https://example.com/newsletter-one",
      sourceId: "tldr-ai",
      group: "newsletter",
      heatScore: null,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "cn-one",
      title: "cn item epsilon",
      url: "https://example.com/cn-one",
      sourceId: "jiqizhixin",
      group: "cn",
      heatScore: null,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ];
  const board = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", { boardSize: 6 });
  assert.equal(board.entries.length, 6);
  assert.deepEqual(
    board.entries.map((entry) => entry.group).sort(),
    ["ai-news", "cn", "github", "newsletter", "official", "papers"],
  );
  assert.equal(entryById(board, "github-0").focusScore, 70);
  assert.equal(entryById(board, "news-one").focusScore, 16); // 6 + 10
  assert.equal(entryById(board, "newsletter-one").focusScore, 10);
});

test("buildFocusBoard：Pass 2 每组 ≤3，按分降序且跳过第 4 条 github", () => {
  const items: FeedItem[] = [
    makeFeedItem({
      id: "gh-1",
      title: "repo one alpha",
      url: "https://github.com/example/gh-1",
      sourceId: "github-trending",
      group: "github",
      heatScore: 100,
      publishedAt: null,
    }),
    makeFeedItem({
      id: "gh-2",
      title: "repo two beta",
      url: "https://github.com/example/gh-2",
      sourceId: "hotrepo",
      group: "github",
      heatScore: 99,
      publishedAt: null,
    }),
    makeFeedItem({
      id: "gh-3",
      title: "repo three gamma",
      url: "https://github.com/example/gh-3",
      sourceId: "trendshift",
      group: "github",
      heatScore: 98,
      publishedAt: null,
    }),
    makeFeedItem({
      id: "gh-4",
      title: "repo four delta",
      url: "https://github.com/example/gh-4",
      sourceId: "hellogithub",
      group: "github",
      heatScore: 97,
      publishedAt: null,
    }),
    makeFeedItem({
      id: "news-a",
      title: "news alpha story",
      url: "https://example.com/news-a",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 50,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "official-a",
      title: "official beta story",
      url: "https://openai.com/official-a",
      sourceId: "openai-news",
      group: "official",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "papers-a",
      title: "papers gamma story",
      url: "https://example.com/papers-a",
      sourceId: "arxiv",
      group: "papers",
      heatScore: 20,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ];
  const board = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", { boardSize: 6 });
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["gh-1", "gh-2", "gh-3", "news-a", "papers-a", "official-a"],
  );
  assert.equal(board.entries.filter((entry) => entry.group === "github").length, 3);
  assert.equal(board.entries.some((entry) => entry.id === "gh-4"), false);
});

test("buildFocusBoard：同 sourceId 上限 2（Pass 2 / 3a 守住，Pass 3b 才放宽）", () => {
  const makeSourceItems = (): FeedItem[] => [
    makeFeedItem({
      id: "aihot-1",
      title: "source item alpha",
      url: "https://example.com/aihot-1",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 100,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "aihot-2",
      title: "source item beta",
      url: "https://example.com/aihot-2",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 99,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "aihot-3",
      title: "source item gamma",
      url: "https://example.com/aihot-3",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 98,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "aihot-4",
      title: "source item delta",
      url: "https://example.com/aihot-4",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 97,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "techmeme-1",
      title: "source item epsilon",
      url: "https://example.com/techmeme-1",
      sourceId: "techmeme",
      group: "ai-news",
      heatScore: null,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ];

  // boardSize 3：Pass 2 选满后 aihot 只有 2 条（第 3 条被 sourceId 上限跳过）
  const capped = buildFocusBoard([makeArchive("2026-12-20", makeSourceItems())], "daily", {
    boardSize: 3,
  });
  assert.deepEqual(
    capped.entries.map((entry) => entry.id),
    ["aihot-1", "aihot-2", "techmeme-1"],
  );
  assert.equal(capped.entries[0].focusScore, 70);
  assert.equal(capped.entries[1].focusScore, 69.4);
  assert.equal(capped.entries[2].focusScore, 10);

  // boardSize 4：Pass 3b 放宽 sourceId 上限才补进 aihot-3
  const relaxed = buildFocusBoard([makeArchive("2026-12-20", makeSourceItems())], "daily", {
    boardSize: 4,
  });
  assert.deepEqual(
    relaxed.entries.map((entry) => entry.id),
    ["aihot-1", "aihot-2", "aihot-3", "techmeme-1"],
  );
});

test("buildFocusBoard：最终按 focusScore 降序 → publishedAt 降序（null 最后）→ id 升序", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "zzz-older",
          title: "tie zzz older",
          url: "https://example.com/zzz-older",
          sourceId: "hacker-news",
          heatScore: null,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "aaa-newer",
          title: "tie aaa newer",
          url: "https://example.com/aaa-newer",
          sourceId: "techmeme",
          heatScore: null,
          publishedAt: "2026-12-20T12:00:00.000Z",
        }),
        makeFeedItem({
          id: "bbb-no-time",
          title: "tie bbb no time",
          url: "https://example.com/bbb-no-time",
          sourceId: "aihot",
          heatScore: null,
          publishedAt: null,
        }),
      ]),
    ],
    "daily",
  );
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["aaa-newer", "zzz-older", "bbb-no-time"],
  );
});

test("buildFocusBoard / buildFocusBoards：同输入两次调用 deepEqual（确定性）", () => {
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
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "det-3",
        title: "det other story",
        url: "https://openai.com/det-3",
        sourceId: "openai-news",
        group: "official",
        matchedSources: ["yt-openai"],
        publishedAt: "2026-12-20T08:00:00.000Z",
      }),
    ]),
  ];
  const firstWeekly = buildFocusBoard(archives, "weekly");
  const secondWeekly = buildFocusBoard(archives, "weekly");
  assert.deepEqual(firstWeekly, secondWeekly);

  const firstBoards = buildFocusBoards(archives);
  const secondBoards = buildFocusBoards(archives);
  assert.deepEqual(firstBoards, secondBoards);
  assert.deepEqual(Object.keys(firstBoards).sort(), ["daily", "monthly", "weekly"]);
  assert.equal(firstBoards.daily.anchorDate, "2026-12-20");
  assert.equal(firstBoards.weekly.days.length, 2);
  assert.equal(firstBoards.monthly.days.length, 2);
});

test("loadFocusBoards：只读取合法归档，跳过坏 JSON / 非法文件名 / 非法日期 / 非数组 items", () => {
  const tempDataDir = mkdtempSync(join(tmpdir(), "ai-daily-focus-test-"));
  try {
    writeFileSync(
      join(tempDataDir, "2026-12-19.json"),
      JSON.stringify({
        generatedAt: "2026-12-19T00:00:00.000Z",
        items: [
          makeFeedItem({
            id: "load-1",
            title: "load alpha story",
            url: "https://example.com/load-1",
            sourceId: "hacker-news",
            heatScore: 100,
            publishedAt: "2026-12-19T08:00:00.000Z",
          }),
        ],
      }),
      "utf8",
    );
    writeFileSync(
      join(tempDataDir, "2026-12-20.json"),
      JSON.stringify({
        generatedAt: "2026-12-20T00:00:00.000Z",
        items: [
          makeFeedItem({
            id: "load-2",
            title: "load beta story",
            url: "https://example.com/load-2",
            sourceId: "techmeme",
            heatScore: 50,
            publishedAt: "2026-12-20T08:00:00.000Z",
          }),
        ],
      }),
      "utf8",
    );
    // 不应读入：latest.json、notes.txt、非法日历日期、坏 JSON、items 非数组
    writeFileSync(
      join(tempDataDir, "latest.json"),
      JSON.stringify({ items: [makeFeedItem({ id: "from-latest" })] }),
      "utf8",
    );
    writeFileSync(join(tempDataDir, "notes.txt"), "not an archive", "utf8");
    writeFileSync(
      join(tempDataDir, "2026-02-31.json"),
      JSON.stringify({ items: [makeFeedItem({ id: "invalid-date" })] }),
      "utf8",
    );
    writeFileSync(join(tempDataDir, "2026-12-18.json"), "{ not valid json", "utf8");
    writeFileSync(join(tempDataDir, "2026-12-17.json"), JSON.stringify({ items: "nope" }), "utf8");

    const boards = loadFocusBoards(tempDataDir);
    assert.equal(boards.daily.anchorDate, "2026-12-20");
    assert.deepEqual(boards.daily.days, ["2026-12-20"]);
    assert.equal(boards.daily.candidateCount, 1);
    assert.deepEqual(
      boards.daily.entries.map((entry) => entry.id),
      ["load-2"],
    );
    assert.equal(boards.weekly.anchorDate, "2026-12-20");
    assert.deepEqual(boards.weekly.days, ["2026-12-19", "2026-12-20"]);
    assert.equal(boards.weekly.candidateCount, 2);
    assert.deepEqual(
      boards.weekly.entries.map((entry) => entry.id),
      ["load-1", "load-2"],
    );
    assert.equal(boards.weekly.entries[0].focusScore, 67); // 60 + 7 时效（发布 40h 前）
    assert.equal(boards.monthly.period, "monthly");
    assert.deepEqual(boards.monthly.days, ["2026-12-19", "2026-12-20"]);
  } finally {
    rmSync(tempDataDir, { recursive: true, force: true });
  }
});

test("loadFocusBoards：目录不存在或为空时返回三个空榜", () => {
  const missingDataDir = join(tmpdir(), "ai-daily-focus-missing-dir-not-created");
  const missingBoards = loadFocusBoards(missingDataDir);
  assert.equal(missingBoards.daily.period, "daily");
  assert.equal(missingBoards.daily.windowDays, 1);
  assert.equal(missingBoards.weekly.period, "weekly");
  assert.equal(missingBoards.weekly.windowDays, 7);
  assert.equal(missingBoards.monthly.period, "monthly");
  assert.equal(missingBoards.monthly.windowDays, 30);
  for (const board of Object.values(missingBoards)) {
    assert.equal(board.anchorDate, "");
    assert.deepEqual(board.days, []);
    assert.deepEqual(board.entries, []);
    assert.equal(board.candidateCount, 0);
    assert.equal(board.clusterCount, 0);
  }

  const emptyDataDir = mkdtempSync(join(tmpdir(), "ai-daily-focus-empty-"));
  try {
    const emptyBoards = loadFocusBoards(emptyDataDir);
    assert.equal(emptyBoards.daily.anchorDate, "");
    assert.equal(emptyBoards.weekly.entries.length, 0);
    assert.equal(emptyBoards.monthly.clusterCount, 0);
  } finally {
    rmSync(emptyDataDir, { recursive: true, force: true });
  }
});
