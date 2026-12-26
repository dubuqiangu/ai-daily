import test from "node:test";
import assert from "node:assert/strict";
import {
  FOCUS_BOARD_SIZE,
  FOCUS_WINDOW_DAYS,
  MIN_FOCUS_SCORE,
  buildFocusBoard,
  buildFocusBoards,
  type FocusArchive,
  type FocusBoard,
  type FocusEntry,
} from "../src/lib/focus.ts";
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

const EMPTY_DAILY_BOARD = {
  period: "daily",
  windowDays: 1,
  anchorDate: "",
  days: [],
  entries: [],
  candidateCount: 0,
  clusterCount: 0,
} as const;

test("buildFocusBoard：五类分值精确构造（热度 / 共现 / 持续 / 首发 / 时效）", () => {
  // 热度 + top-of-source：github 无 publishedAt 不算新鲜（A2：无真实时间戳不计时效，也不推 fresh）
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
  assert.equal(githubEntry.focusScore, 60); // 60 + 0 + 0 + 0 + 0
  assert.deepEqual(githubEntry.reasons, ["top-of-source"]);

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

  // A3：持续分只按有排名分的在榜天数（scoredDays），daysOn 不计分也不推 persistent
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
  assert.equal(persistentUnscoredBoard.candidateCount, 3);
  assert.equal(persistentUnscoredBoard.clusterCount, 1);
  // 0 + 0 + 0 + 0 + 0 = 0，低于 MIN_FOCUS_SCORE，不入选
  assert.deepEqual(persistentUnscoredBoard.entries, []);

  // 持续（weekly，有排名分 2 天）：热度 30 + 持续 4 + 时效 10 = 44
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

  // A3：出现 3 天但只有 2 天有排名分 → daysOn=3、scoredDays=2 → 持续仍为 4（不是 8）
  const mixedDaysBoard = buildFocusBoard(
    [
      makeArchive("2026-12-18", [
        makeFeedItem({
          id: "mixed-d1",
          title: "mixed scored story",
          url: "https://example.com/mixed-scored",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-19", [
        makeFeedItem({
          id: "mixed-d2",
          title: "mixed scored story",
          url: "https://example.com/mixed-scored",
          sourceId: "hacker-news",
          heatScore: null,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "mixed-d3",
          title: "mixed scored story",
          url: "https://example.com/mixed-scored",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T00:00:00.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  const mixedDaysEntry = entryById(mixedDaysBoard, "mixed-d1");
  assert.equal(mixedDaysEntry.daysOn, 3);
  assert.equal(mixedDaysEntry.scoredDays, 2);
  assert.equal(mixedDaysEntry.mergedCount, 3);
  assert.equal(mixedDaysEntry.focusScore, 44); // 30 + 0 + 4 + 0 + 10
  assert.deepEqual(mixedDaysEntry.reasons, ["persistent", "fresh"]);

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

  // 时效衰减：weekly 发布 3 天前（距 anchorEnd 正好 72h）→ 10 - 3 * ceil((72-24)/24) = 4
  const staleBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "stale-item",
          title: "stale story",
          url: "https://example.com/stale",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-17T15:59:59.999Z",
        }),
      ]),
    ],
    "weekly",
  );
  const staleEntry = entryById(staleBoard, "stale-item");
  assert.equal(staleEntry.focusScore, 34); // 30 + 4
  assert.deepEqual(staleEntry.reasons, []);
});

test("buildFocusBoard：A2 daily 过滤 official/newsletter/cn 的未来时间戳与 48h 上界，保留 github/ai-news/papers", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "keep-github-no-time",
          title: "keep github no time",
          url: "https://github.com/example/keep-github",
          sourceId: "github-trending",
          group: "github",
          heatScore: 100,
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-news-no-time",
          title: "keep news no time",
          url: "https://example.com/keep-news",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 100,
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-papers-no-time",
          title: "keep papers no time",
          url: "https://example.com/keep-papers",
          sourceId: "arxiv",
          group: "papers",
          heatScore: 100,
          publishedAt: null,
        }),
        makeFeedItem({
          id: "keep-github-future",
          title: "keep github future",
          url: "https://github.com/example/keep-github-future",
          sourceId: "github-trending",
          group: "github",
          heatScore: 100,
          publishedAt: "2026-12-21T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "drop-official-stale",
          title: "drop official stale",
          url: "https://example.com/drop-official-stale",
          sourceId: "openai-news",
          group: "official",
          heatScore: 100,
          publishedAt: "2026-12-17T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "drop-official-no-time",
          title: "drop official no time",
          url: "https://example.com/drop-official-no-time",
          sourceId: "openai-news",
          group: "official",
          heatScore: 100,
          publishedAt: null,
        }),
        makeFeedItem({
          id: "drop-official-future",
          title: "drop official future",
          url: "https://example.com/drop-official-future",
          sourceId: "openai-news",
          group: "official",
          heatScore: 100,
          publishedAt: "2026-12-20T16:00:00.000Z",
        }),
        makeFeedItem({
          id: "keep-newsletter-boundary",
          title: "keep newsletter boundary",
          url: "https://example.com/keep-newsletter",
          sourceId: "tldr-ai",
          group: "newsletter",
          heatScore: 100,
          publishedAt: "2026-12-18T15:59:59.999Z", // 距东八区日界 23:59:59.999 正好 48h
        }),
        makeFeedItem({
          id: "drop-newsletter-over",
          title: "drop newsletter over",
          url: "https://example.com/drop-newsletter",
          sourceId: "tldr-ai",
          group: "newsletter",
          heatScore: 100,
          publishedAt: "2026-12-18T15:59:59.998Z", // 超过 48h 1ms
        }),
        makeFeedItem({
          id: "drop-cn-stale",
          title: "drop cn stale",
          url: "https://example.com/drop-cn-stale",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 100,
          publishedAt: "2026-12-18T15:59:59.000Z", // 超过 48h 0.999s
        }),
        makeFeedItem({
          id: "keep-cn-fresh",
          title: "keep cn fresh",
          url: "https://example.com/keep-cn",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 100,
          publishedAt: "2026-12-19T00:00:00.000Z",
        }),
        makeFeedItem({
          id: "drop-cn-future",
          title: "drop cn future",
          url: "https://example.com/drop-cn-future",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 100,
          publishedAt: "2026-12-20T16:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.anchorDate, "2026-12-20");
  assert.deepEqual(board.days, ["2026-12-20"]);
  assert.equal(board.candidateCount, 6);
  assert.deepEqual(
    board.entries.map((entry) => entry.id).sort(),
    [
      "keep-cn-fresh",
      "keep-github-future",
      "keep-github-no-time",
      "keep-news-no-time",
      "keep-newsletter-boundary",
      "keep-papers-no-time",
    ],
  );
  // 未来时间戳的 github 仍保留，但时效分 0 且不推 fresh
  const futureGithub = entryById(board, "keep-github-future");
  assert.equal(futureGithub.focusScore, 60);
  assert.deepEqual(futureGithub.reasons, ["top-of-source"]);
  // 48h 边界内：热度 60 + 时效分（newsletter 距日界正好 48h → 7 分；cn 距日界 39.999h → 7 分）
  assert.equal(entryById(board, "keep-newsletter-boundary").focusScore, 67);
  assert.equal(entryById(board, "keep-cn-fresh").focusScore, 67);
});

test("buildFocusBoard：A2 时效分边界（24h、超 24h、超 48h、未来、无时间、月榜恒 0）与 fresh 理由条件", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "fresh-24h",
          title: "fresh alpha apple",
          url: "https://example.com/fresh-24h",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-19T15:59:59.999Z", // 距 anchorEnd 正好 24h
        }),
        makeFeedItem({
          id: "fresh-over-24h",
          title: "fresh bravo banana",
          url: "https://example.com/fresh-over-24h",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-19T15:59:59.998Z", // 24h + 1ms → 7 分
        }),
        makeFeedItem({
          id: "fresh-over-48h",
          title: "fresh charlie cherry",
          url: "https://example.com/fresh-over-48h",
          sourceId: "aihot",
          heatScore: 50,
          publishedAt: "2026-12-18T15:59:59.998Z", // 48h + 1ms → 4 分
        }),
        makeFeedItem({
          id: "fresh-too-old",
          title: "fresh delta dragon",
          url: "https://example.com/fresh-too-old",
          sourceId: "jiqizhixin",
          group: "cn",
          heatScore: 50,
          publishedAt: "2026-12-15T15:59:59.999Z", // 120h → 10 - 12 → 0
        }),
        makeFeedItem({
          id: "fresh-future",
          title: "fresh echo eagle",
          url: "https://example.com/fresh-future",
          sourceId: "tldr-ai",
          group: "newsletter",
          heatScore: 50,
          publishedAt: "2026-12-20T16:00:00.000Z", // 晚于 anchorEnd → 0
        }),
        makeFeedItem({
          id: "fresh-no-time",
          title: "fresh foxtrot falcon",
          url: "https://example.com/fresh-no-time",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: null,
        }),
      ]),
    ],
    "weekly",
  );
  assert.equal(board.entries.length, 6);

  const exactlyDay = entryById(board, "fresh-24h");
  assert.equal(exactlyDay.focusScore, 40); // 30 + 10
  assert.deepEqual(exactlyDay.reasons, ["fresh"]);

  const overDay = entryById(board, "fresh-over-24h");
  assert.equal(overDay.focusScore, 37); // 30 + 7
  assert.deepEqual(overDay.reasons, []);

  const overTwoDays = entryById(board, "fresh-over-48h");
  assert.equal(overTwoDays.focusScore, 34); // 30 + 4
  assert.deepEqual(overTwoDays.reasons, []);

  const tooOld = entryById(board, "fresh-too-old");
  assert.equal(tooOld.focusScore, 30);
  assert.deepEqual(tooOld.reasons, []);

  const future = entryById(board, "fresh-future");
  assert.equal(future.focusScore, 30);
  assert.deepEqual(future.reasons, []);

  const noTime = entryById(board, "fresh-no-time");
  assert.equal(noTime.focusScore, 30);
  assert.deepEqual(noTime.reasons, []);

  // monthly：同一批条目时效恒为 0
  const monthly = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "monthly-fresh",
          title: "monthly fresh story",
          url: "https://example.com/monthly-fresh",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T15:59:59.999Z",
        }),
      ]),
    ],
    "monthly",
  );
  const monthlyFresh = entryById(monthly, "monthly-fresh");
  assert.equal(monthlyFresh.focusScore, 30);
  assert.deepEqual(monthlyFresh.reasons, []);
});

test("buildFocusBoard：A1 generatedAt 作为日界锚点，缺失或非法时回退东八区当日 23:59:59.999", () => {
  const item = makeFeedItem({
    id: "generated-at-item",
    title: "generated at story",
    url: "https://example.com/generated-at",
    sourceId: "hacker-news",
    heatScore: 50,
    publishedAt: "2026-12-20T16:00:00.000Z", // 晚于东八区日界，但早于 generatedAt 18:00Z
  });

  const withGeneratedAt = buildFocusBoard(
    [makeArchive("2026-12-20", [item], "2026-12-20T18:00:00.000Z")],
    "weekly",
  );
  const anchored = entryById(withGeneratedAt, "generated-at-item");
  assert.equal(anchored.focusScore, 40); // 30 + 时效 10（距 generatedAt 2h）
  assert.deepEqual(anchored.reasons, ["fresh"]);

  for (const invalidGeneratedAt of [undefined, "", "not-a-time", "2026-12-20", "2026-02-31T00:00:00.000Z"]) {
    const fallbackBoard = buildFocusBoard(
      [
        makeArchive(
          "2026-12-20",
          [item],
          invalidGeneratedAt,
        ),
      ],
      "weekly",
    );
    const fallbackEntry = entryById(fallbackBoard, "generated-at-item");
    assert.equal(fallbackEntry.focusScore, 30, `expected fallback for ${String(invalidGeneratedAt)}`);
    assert.deepEqual(fallbackEntry.reasons, []);
  }

  // daily 候选过滤也用 generatedAt：晚于 generatedAt 或距 generatedAt 超过 48h 的 official 条目剔除
  const officialKeep = makeFeedItem({
    id: "official-keep",
    title: "officialkeeponly",
    url: "https://openai.com/official-keep",
    sourceId: "openai-news",
    group: "official",
    heatScore: 50,
    publishedAt: "2026-12-18T12:00:00.000Z", // 距 generatedAt 12:00Z 正好 48h
  });
  const officialAfterGeneratedAt = makeFeedItem({
    id: "official-after",
    title: "officialafteronly",
    url: "https://openai.com/official-after",
    sourceId: "openai-news",
    group: "official",
    heatScore: 50,
    publishedAt: "2026-12-20T12:00:00.001Z", // 晚于 generatedAt 1ms
  });
  const officialBetween = makeFeedItem({
    id: "official-between",
    title: "officialbetweenonly",
    url: "https://openai.com/official-between",
    sourceId: "openai-news",
    group: "official",
    heatScore: 50,
    publishedAt: "2026-12-20T14:00:00.000Z", // 晚于 generatedAt，但早于回退日界
  });
  const officialTooOld = makeFeedItem({
    id: "official-too-old",
    title: "officialtoooldonly",
    url: "https://openai.com/official-too-old",
    sourceId: "openai-news",
    group: "official",
    heatScore: 50,
    publishedAt: "2026-12-18T11:59:59.999Z", // 距 generatedAt 超过 48h 1ms
  });

  const anchoredDaily = buildFocusBoard(
    [
      makeArchive(
        "2026-12-20",
        [officialKeep, officialAfterGeneratedAt, officialBetween, officialTooOld],
        "2026-12-20T12:00:00.000Z",
      ),
    ],
    "daily",
  );
  assert.equal(anchoredDaily.candidateCount, 1);
  assert.deepEqual(
    anchoredDaily.entries.map((entry) => entry.id),
    ["official-keep"],
  );
  assert.equal(entryById(anchoredDaily, "official-keep").focusScore, 37); // 30 + 7（距 generatedAt 48h）

  const fallbackDaily = buildFocusBoard(
    [makeArchive("2026-12-20", [officialKeep, officialAfterGeneratedAt, officialBetween, officialTooOld])],
    "daily",
  );
  // 回退日界 15:59:59.999Z：keep 距回退日界 51.999h 超 48h 剔除；after / between 保留
  assert.equal(fallbackDaily.candidateCount, 2);
  assert.deepEqual(
    fallbackDaily.entries.map((entry) => entry.id).sort(),
    ["official-after", "official-between"],
  );
});

test("buildFocusBoard：A1 只有锚点归档的 generatedAt 参与日界计算", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-19", [], "2026-12-19T18:00:00.000Z"),
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "non-anchor-generated-at",
          title: "non anchor generated at story",
          url: "https://example.com/non-anchor",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T16:00:00.000Z",
        }),
      ]),
    ],
    "weekly",
  );
  // 锚点是 2026-12-20（无 generatedAt）→ 回退 15:59:59.999Z → 16:00Z 属未来，时效 0
  const entry = entryById(board, "non-anchor-generated-at");
  assert.equal(entry.focusScore, 30);
  assert.deepEqual(entry.reasons, []);
});

test("buildFocusBoard：A4 首发分按簇内分组判定（leader 非官方也可得，仅官方分组不得）", () => {
  // 簇内同时含官方与非官方，leader 是 ai-news（heatScore 更高）
  const crossLeaderBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "cross-official",
          title: "alpha beta gamma",
          url: "https://openai.com/cross-official",
          sourceId: "openai-news",
          group: "official",
          heatScore: null,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
        makeFeedItem({
          id: "cross-hn",
          title: "alpha beta gamma",
          url: "https://example.com/cross-hn",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const crossEntry = entryById(crossLeaderBoard, "cross-hn");
  assert.equal(crossEntry.group, "ai-news");
  assert.equal(crossEntry.sourceCount, 2);
  assert.equal(crossEntry.focusScore, 60); // 30 热度 + 10 共现 + 10 首发 + 10 时效
  assert.deepEqual(crossEntry.reasons, ["multi-source", "official-first", "fresh"]);

  // 簇内全是 official 分组（不同厂商合并）：不得首发分
  const officialOnlyBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "official-only-openai",
          title: "alpha beta gamma",
          url: "https://openai.com/official-only",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "official-only-anthropic",
          title: "alpha beta gamma",
          url: "https://anthropic.com/official-only",
          sourceId: "anthropic-claude",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(officialOnlyBoard.clusterCount, 1);
  const officialOnlyEntry = officialOnlyBoard.entries[0];
  assert.equal(officialOnlyEntry.sourceCount, 2);
  assert.equal(officialOnlyEntry.focusScore, 50); // 30 + 10 + 0 + 0 + 10
  assert.deepEqual(officialOnlyEntry.reasons, ["multi-source", "fresh"]);
});

test("buildFocusBoard：A5 related 按 org 聚合（同厂商多 unit 取最优），仅同链接以 null 占位且 sourceId 稳定选取", () => {
  // 同厂商 openai 有官网与 YouTube 两个 unit：取 compareRelatedUnits 最优（heatScore 更高）
  const orgBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "related-leader",
          title: "alpha beta gamma delta",
          url: "https://example.com/related-leader",
          sourceId: "hacker-news",
          heatScore: 100,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "related-openai-blog",
          title: "alpha beta gamma",
          url: "https://openai.com/related-openai",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
        makeFeedItem({
          id: "related-openai-yt",
          title: "alpha beta gamma",
          url: "https://www.youtube.com/watch?v=relatedyt123",
          sourceId: "yt-openai",
          group: "official",
          heatScore: 80,
          publishedAt: "2026-12-20T09:00:00.000Z",
        }),
        makeFeedItem({
          id: "related-techmeme",
          title: "alpha beta gamma",
          url: "https://example.com/related-techmeme",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T11:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(orgBoard.clusterCount, 1);
  const orgEntry = orgBoard.entries[0];
  assert.equal(orgEntry.id, "related-leader");
  assert.equal(orgEntry.sourceCount, 3); // hacker-news + openai（官网/YouTube 合 1 家）+ techmeme
  assert.equal(orgEntry.relatedTotal, 2);
  assert.equal(orgEntry.related.length, 2);
  assert.deepEqual(orgEntry.related, [
    {
      sourceId: "yt-openai",
      orgId: "openai",
      title: "alpha beta gamma",
      url: "https://www.youtube.com/watch?v=relatedyt123",
      group: "official",
    },
    {
      sourceId: "techmeme",
      orgId: "techmeme",
      title: "alpha beta gamma",
      url: "https://example.com/related-techmeme",
      group: "ai-news",
    },
  ]);

  // 仅同链接收录：优先非 leader sourceId（字典序），同链接条目 title/url/group 为 null
  const fallbackBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "fallback-leader",
          title: "fallback story",
          url: "https://example.com/fallback-leader",
          sourceId: "hacker-news",
          heatScore: 100,
          matchedSources: ["yt-openai", "google-ai-blog", "google-research", "zeta-news", "alpha-news"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const fallbackEntry = entryById(fallbackBoard, "fallback-leader");
  assert.equal(fallbackEntry.sourceCount, 5); // hacker-news + openai + google（官网/研究合 1 家）+ zeta-news + alpha-news
  assert.equal(fallbackEntry.relatedTotal, 4);
  assert.deepEqual(fallbackEntry.related, [
    {
      sourceId: "alpha-news",
      orgId: "alpha-news",
      title: null,
      url: null,
      group: null,
    },
    {
      sourceId: "google-ai-blog", // google 两个来源中非 leader 且字典序最小
      orgId: "google",
      title: null,
      url: null,
      group: null,
    },
    {
      sourceId: "yt-openai",
      orgId: "openai",
      title: null,
      url: null,
      group: null,
    },
    {
      sourceId: "zeta-news",
      orgId: "zeta-news",
      title: null,
      url: null,
      group: null,
    },
  ]);
});

test("buildFocusBoard：A5 related 排序（有标题在前、仅同链接在后）与截断 8 条但 relatedTotal 不截断", () => {
  // 有标题 / 链接的在前，仅同链接的在后
  const mixedBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "mixed-leader",
          title: "alpha beta gamma delta",
          url: "https://example.com/mixed-leader",
          sourceId: "hacker-news",
          heatScore: 100,
          matchedSources: ["zzz-news"],
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "mixed-techmeme",
          title: "alpha beta gamma",
          url: "https://example.com/mixed-techmeme",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T11:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const mixedEntry = entryById(mixedBoard, "mixed-leader");
  assert.equal(mixedEntry.sourceCount, 3);
  assert.equal(mixedEntry.relatedTotal, 2);
  assert.deepEqual(
    mixedEntry.related.map((related) => related.sourceId),
    ["techmeme", "zzz-news"],
  );
  assert.equal(mixedEntry.related[0].title, "alpha beta gamma");
  assert.equal(mixedEntry.related[1].title, null);

  // 12 个仅同链接来源：related 截断为 8，relatedTotal = sourceCount - 1 = 12 不截断
  const matchedSources = Array.from(
    { length: 12 },
    (_, index) => `src-${String(index + 1).padStart(2, "0")}`,
  );
  const truncatedBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "truncated-leader",
          title: "truncated story",
          url: "https://example.com/truncated-leader",
          sourceId: "hacker-news",
          heatScore: 100,
          matchedSources,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "daily",
  );
  const truncatedEntry = entryById(truncatedBoard, "truncated-leader");
  assert.equal(truncatedEntry.sourceCount, 13);
  assert.equal(truncatedEntry.relatedTotal, 12);
  assert.equal(truncatedEntry.related.length, 8);
  assert.deepEqual(
    truncatedEntry.related.map((related) => related.sourceId),
    ["src-01", "src-02", "src-03", "src-04", "src-05", "src-06", "src-07", "src-08"],
  );
});

test("buildFocusBoard：weekly 7 天 / monthly 30 天窗口与 anchor 选择；非法或窗口内无归档返回空榜", () => {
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
        heatScore: 100,
        publishedAt: null,
      }),
    ]),
  );

  const daily = buildFocusBoard(archives, "daily");
  assert.equal(daily.anchorDate, "2026-12-20");
  assert.deepEqual(daily.days, ["2026-12-20"]);
  assert.equal(daily.candidateCount, 1);
  assert.equal(daily.entries.length, 1);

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

  // A8：anchorDate 非法 → 空榜
  assert.deepEqual(buildFocusBoard(archives, "daily", { anchorDate: "2026-02-31" }), {
    ...EMPTY_DAILY_BOARD,
    entries: [],
  });

  // A8：anchorDate 合法但窗口内无归档 → 空榜（anchorDate 为 ""）
  const outsideWindowArchives = [makeArchive("2026-12-01", [makeFeedItem()])];
  assert.deepEqual(
    buildFocusBoard(outsideWindowArchives, "weekly", { anchorDate: "2026-12-20" }),
    {
      period: "weekly",
      windowDays: FOCUS_WINDOW_DAYS.weekly,
      anchorDate: "",
      days: [],
      entries: [],
      candidateCount: 0,
      clusterCount: 0,
    },
  );
  // 归档都晚于 anchorDate：窗口内同样无归档
  assert.deepEqual(
    buildFocusBoard([makeArchive("2026-12-21", [makeFeedItem()])], "daily", {
      anchorDate: "2026-12-20",
    }),
    { ...EMPTY_DAILY_BOARD, entries: [] },
  );
});

test("buildFocusBoard：空归档与非法日期归档返回空榜；常量口径正确", () => {
  assert.deepEqual(buildFocusBoard([], "daily"), { ...EMPTY_DAILY_BOARD, entries: [] });
  assert.deepEqual(
    buildFocusBoard(
      [
        makeArchive("2026-02-31", [makeFeedItem()]),
        makeArchive("not-a-date", [makeFeedItem()]),
      ],
      "daily",
    ),
    { ...EMPTY_DAILY_BOARD, entries: [] },
  );
  assert.deepEqual(FOCUS_WINDOW_DAYS, { daily: 1, weekly: 7, monthly: 30 });
  assert.deepEqual(FOCUS_BOARD_SIZE, { daily: 8, weekly: 10, monthly: 12 });
  assert.equal(MIN_FOCUS_SCORE, 30);

  const boards = buildFocusBoards([]);
  assert.equal(boards.daily.period, "daily");
  assert.equal(boards.daily.windowDays, 1);
  assert.equal(boards.weekly.period, "weekly");
  assert.equal(boards.weekly.windowDays, 7);
  assert.equal(boards.monthly.period, "monthly");
  assert.equal(boards.monthly.windowDays, 30);
  assert.equal(boards.monthly.entries.length, 0);
});

test("buildFocusBoard：A6 无每组保底、低于 MIN_FOCUS_SCORE=30 不入选、达标不足不补满", () => {
  const items: FeedItem[] = [
    makeFeedItem({
      id: "github-high",
      title: "repo high item",
      url: "https://github.com/example/high",
      sourceId: "github-trending",
      group: "github",
      heatScore: 100,
      publishedAt: null,
    }),
    makeFeedItem({
      id: "news-high",
      title: "news high item",
      url: "https://example.com/news-high",
      sourceId: "hacker-news",
      group: "ai-news",
      heatScore: 50,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    // 以下均 < 30，即使覆盖各分组也不应被保底选入（标题互不相似，避免合并抬分）
    makeFeedItem({
      id: "official-low",
      title: "officialonly",
      url: "https://openai.com/official-low",
      sourceId: "openai-news",
      group: "official",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "papers-low",
      title: "papersonly",
      url: "https://example.com/papers-low",
      sourceId: "arxiv",
      group: "papers",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "newsletter-low",
      title: "newsletteronly",
      url: "https://example.com/newsletter-low",
      sourceId: "tldr-ai",
      group: "newsletter",
      heatScore: null,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "cn-low",
      title: "cnonly",
      url: "https://example.com/cn-low",
      sourceId: "jiqizhixin",
      group: "cn",
      heatScore: 10,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ];
  const board = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", { boardSize: 8 });
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["github-high", "news-high"],
  );
  assert.equal(board.entries.length, 2); // 不足 8 条如实保留 2 条，不补
  assert.equal(entryById(board, "github-high").focusScore, 60);
  assert.equal(entryById(board, "news-high").focusScore, 40);
  for (const excludedId of ["official-low", "papers-low", "newsletter-low", "cn-low"]) {
    assert.equal(board.entries.some((entry) => entry.id === excludedId), false);
  }

  // 门槛恰好 30：30 入选，29.4 不入选
  const thresholdBoard = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "score-exact-30",
          title: "score exact thirty",
          url: "https://example.com/score-exact-30",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "score-below-30",
          title: "score below thirty",
          url: "https://example.com/score-below-30",
          sourceId: "techmeme",
          heatScore: 49,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
      ]),
    ],
    "monthly",
  );
  assert.deepEqual(
    thresholdBoard.entries.map((entry) => entry.id),
    ["score-exact-30"],
  );
  assert.equal(thresholdBoard.entries[0].focusScore, 30);

  // boardSize: 0 → 不选任何条目
  const zeroSizeBoard = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", {
    boardSize: 0,
  });
  assert.deepEqual(zeroSizeBoard.entries, []);
});

test("buildFocusBoard：A6 Pass 2 每组 ≤3，跳过第 4 条 github", () => {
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
      heatScore: 50,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "papers-a",
      title: "papers gamma story",
      url: "https://example.com/papers-a",
      sourceId: "arxiv",
      group: "papers",
      heatScore: 40,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
  ];
  const board = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", { boardSize: 6 });
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["gh-1", "gh-2", "gh-3", "news-a", "official-a", "papers-a"],
  );
  assert.equal(board.entries.filter((entry) => entry.group === "github").length, 3);
  assert.equal(board.entries.some((entry) => entry.id === "gh-4"), false);
});

test("buildFocusBoard：A6 同 sourceId 上限 2（Pass 2 / 3a 守住，Pass 3b 才放宽）", () => {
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
      heatScore: 50,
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
  assert.equal(capped.entries[0].focusScore, 70); // 60 + 10
  assert.equal(capped.entries[1].focusScore, 69.4); // 59.4 + 10
  assert.equal(capped.entries[2].focusScore, 40); // 30 + 10

  // boardSize 4：Pass 3b 放宽 sourceId 上限才补进 aihot-3
  const relaxed = buildFocusBoard([makeArchive("2026-12-20", makeSourceItems())], "daily", {
    boardSize: 4,
  });
  assert.deepEqual(
    relaxed.entries.map((entry) => entry.id),
    ["aihot-1", "aihot-2", "aihot-3", "techmeme-1"],
  );
});

test("buildFocusBoard：A6 Pass 3a 放宽组上限（仍守 sourceId ≤2），之后 Pass 3b 才放宽 sourceId", () => {
  const items: FeedItem[] = [
    makeFeedItem({
      id: "relax-aihot-1",
      title: "relaxalpha",
      url: "https://example.com/relax-1",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 100,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "relax-aihot-2",
      title: "relaxbravo",
      url: "https://example.com/relax-2",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 99,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "relax-aihot-3",
      title: "relaxcharlie",
      url: "https://example.com/relax-3",
      sourceId: "aihot",
      group: "ai-news",
      heatScore: 98,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "relax-techmeme-1",
      title: "relaxdelta",
      url: "https://example.com/relax-4",
      sourceId: "techmeme",
      group: "ai-news",
      heatScore: 97,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "relax-techmeme-2",
      title: "relaxecho",
      url: "https://example.com/relax-5",
      sourceId: "techmeme",
      group: "ai-news",
      heatScore: 96,
      publishedAt: "2026-12-20T10:00:00.000Z",
    }),
    makeFeedItem({
      id: "relax-github-1",
      title: "relaxrepo",
      url: "https://github.com/example/relax-1",
      sourceId: "github-trending",
      group: "github",
      heatScore: 50,
      publishedAt: null,
    }),
  ];

  // Pass 2：aihot-1、aihot-2（source 上限 2）、techmeme-1（组上限 3）、github-1 → 4 条
  // Pass 3a：techmeme-2 补入（组上限放宽、source 仍 ≤2）；aihot-3 被 source 上限挡住
  const relaxedGroup = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", {
    boardSize: 5,
  });
  assert.deepEqual(
    relaxedGroup.entries.map((entry) => entry.id),
    ["relax-aihot-1", "relax-aihot-2", "relax-techmeme-1", "relax-techmeme-2", "relax-github-1"],
  );
  assert.equal(relaxedGroup.entries.some((entry) => entry.id === "relax-aihot-3"), false);

  // boardSize 6：Pass 3b 放宽 source 上限才补入 aihot-3
  const relaxedSource = buildFocusBoard([makeArchive("2026-12-20", items)], "daily", {
    boardSize: 6,
  });
  assert.deepEqual(
    relaxedSource.entries.map((entry) => entry.id),
    [
      "relax-aihot-1",
      "relax-aihot-2",
      "relax-aihot-3",
      "relax-techmeme-1",
      "relax-techmeme-2",
      "relax-github-1",
    ],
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
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({
          id: "aaa-newer",
          title: "tie aaa newer",
          url: "https://example.com/aaa-newer",
          sourceId: "techmeme",
          heatScore: 50,
          publishedAt: "2026-12-20T12:00:00.000Z",
        }),
        makeFeedItem({
          id: "bbb-no-time",
          title: "tie bbb no time",
          url: "https://example.com/bbb-no-time",
          sourceId: "aihot",
          heatScore: 50,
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

test("buildFocusBoard：A8 非法条目（sourceId / title / url / group）被过滤", () => {
  const board = buildFocusBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({
          id: "valid-item",
          title: "valid candidate item",
          url: "https://example.com/valid-item",
          sourceId: "hacker-news",
          heatScore: 50,
          publishedAt: "2026-12-20T10:00:00.000Z",
        }),
        makeFeedItem({ id: "empty-source", sourceId: "", url: "https://example.com/empty-source" }),
        makeFeedItem({
          id: "non-string-source",
          sourceId: 123 as unknown as string,
          url: "https://example.com/non-string-source",
        }),
        makeFeedItem({
          id: "null-title",
          title: null as unknown as string,
          url: "https://example.com/null-title",
        }),
        makeFeedItem({ id: "empty-url", url: "", sourceId: "techmeme" }),
        makeFeedItem({ id: "blank-url", url: "   ", sourceId: "techmeme" }),
        makeFeedItem({
          id: "non-string-url",
          url: 456 as unknown as string,
          sourceId: "techmeme",
        }),
        makeFeedItem({
          id: "invalid-group",
          group: "unknown" as unknown as FeedItem["group"],
          url: "https://example.com/invalid-group",
          sourceId: "techmeme",
        }),
      ]),
    ],
    "daily",
  );
  assert.equal(board.candidateCount, 1);
  assert.equal(board.clusterCount, 1);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["valid-item"],
  );
});
