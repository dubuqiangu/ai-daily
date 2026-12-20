import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WEEKLY_PER_SOURCE_CAP,
  WEEKLY_WINDOW_DAYS,
  buildWeeklyBoard,
  compareWeeklyEntries,
  selectWeeklyArchiveDates,
  type WeeklyArchive,
  type WeeklyBoardEntry,
} from "../src/lib/weekly-board.ts";
import { loadWeeklyBoard } from "../src/lib/weekly-archives.ts";
import type { FeedItem } from "../src/lib/types.ts";

function makeFeedItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: "github-trending-aaaa0001",
    title: "示例条目",
    url: "https://example.com/item-a",
    sourceId: "github-trending",
    group: "github",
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

function makeWeeklyEntry(overrides: Partial<WeeklyBoardEntry> = {}): WeeklyBoardEntry {
  return {
    ...makeFeedItem({ id: "entry-base", url: "https://example.com/base" }),
    heatScore: null,
    totalScore: 0,
    daysOn: 1,
    scoredDays: 0,
    bestScore: null,
    ...overrides,
  };
}

function makeArchive(date: string, items: FeedItem[]): WeeklyArchive {
  return { date, data: { items } };
}

test("selectWeeklyArchiveDates：闭区间 7 天包含 anchor-6、排除 anchor-7，结果升序去重", () => {
  const availableDates = [
    "2026-12-13", // anchor - 7，排除
    "2026-12-20", // 锚点
    "2026-12-14", // anchor - 6，纳入
    "2026-12-19",
    "2026-12-19", // 重复
    "2026-12-21", // 晚于锚点，排除
  ];
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-12-20"), [
    "2026-12-14",
    "2026-12-19",
    "2026-12-20",
  ]);
});

test("selectWeeklyArchiveDates：跳过非 YYYY-MM-DD 与不存在的日历日期", () => {
  const availableDates = [
    "2026-2-1",
    "2026-02-31",
    "not-a-date",
    "",
    "2026-12-18",
    "2026-12-19",
  ];
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-12-20"), [
    "2026-12-18",
    "2026-12-19",
  ]);
});

test("selectWeeklyArchiveDates：支持自定义 windowDays，非法锚点或 windowDays<1 返回空数组", () => {
  const availableDates = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-20"];
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-12-20", 3), [
    "2026-12-18",
    "2026-12-20",
  ]);
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-12-20", 1), ["2026-12-20"]);
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-12-20", 0), []);
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-13-01"), []);
  assert.deepEqual(selectWeeklyArchiveDates(availableDates, "2026-02-31"), []);
});

test("compareWeeklyEntries：有计分天的条目排在从未计分条目之前", () => {
  const scored = makeWeeklyEntry({
    id: "scored",
    scoredDays: 1,
    totalScore: 10,
    bestScore: 10,
    publishedAt: "2026-12-18T00:00:00.000Z",
  });
  const unscored = makeWeeklyEntry({
    id: "unscored",
    scoredDays: 0,
    totalScore: 0,
    bestScore: null,
    publishedAt: "2026-12-20T00:00:00.000Z",
  });
  assert.ok(compareWeeklyEntries(scored, unscored) < 0);
  assert.ok(compareWeeklyEntries(unscored, scored) > 0);
});

test("compareWeeklyEntries：计分条目依次按 totalScore、daysOn、bestScore、publishedAt 降序与 id 升序", () => {
  const base = {
    scoredDays: 2,
    totalScore: 150,
    daysOn: 2,
    bestScore: 90,
    publishedAt: "2026-12-20T00:00:00.000Z",
  };
  // totalScore 降序
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "higher-total", totalScore: 160 }),
      makeWeeklyEntry({ ...base, id: "lower-total", totalScore: 150 }),
    ) < 0,
  );
  // totalScore 相同时 daysOn 降序
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "more-days", daysOn: 3 }),
      makeWeeklyEntry({ ...base, id: "fewer-days", daysOn: 2 }),
    ) < 0,
  );
  // totalScore、daysOn 相同时 bestScore 降序
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "higher-best", bestScore: 100 }),
      makeWeeklyEntry({ ...base, id: "lower-best", bestScore: 90 }),
    ) < 0,
  );
  // bestScore 为 null 排最后
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "has-best", bestScore: 10 }),
      makeWeeklyEntry({ ...base, id: "null-best", bestScore: null }),
    ) < 0,
  );
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "null-best", bestScore: null }),
      makeWeeklyEntry({ ...base, id: "has-best", bestScore: 10 }),
    ) > 0,
  );
  // 分数相同时 publishedAt 降序（无时间最后）
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "newer", publishedAt: "2026-12-20T06:00:00.000Z" }),
      makeWeeklyEntry({ ...base, id: "older", publishedAt: "2026-12-20T00:00:00.000Z" }),
    ) < 0,
  );
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "has-time", publishedAt: "2026-12-01T00:00:00.000Z" }),
      makeWeeklyEntry({ ...base, id: "no-time", publishedAt: null }),
    ) < 0,
  );
  // 全部相同按 id 升序
  assert.ok(
    compareWeeklyEntries(
      makeWeeklyEntry({ ...base, id: "aaa" }),
      makeWeeklyEntry({ ...base, id: "bbb" }),
    ) < 0,
  );
  assert.equal(
    compareWeeklyEntries(makeWeeklyEntry({ ...base, id: "same" }), makeWeeklyEntry({ ...base, id: "same" })),
    0,
  );
});

test("compareWeeklyEntries：从未计分条目按 publishedAt 降序 → id 升序，不受 daysOn 影响", () => {
  const olderWithMoreDays = makeWeeklyEntry({
    id: "aaa",
    scoredDays: 0,
    totalScore: 0,
    daysOn: 5,
    bestScore: null,
    publishedAt: "2026-12-18T00:00:00.000Z",
  });
  const newerWithFewerDays = makeWeeklyEntry({
    id: "zzz",
    scoredDays: 0,
    totalScore: 0,
    daysOn: 1,
    bestScore: null,
    publishedAt: "2026-12-20T00:00:00.000Z",
  });
  const noTime = makeWeeklyEntry({
    id: "mmm",
    scoredDays: 0,
    totalScore: 0,
    daysOn: 3,
    bestScore: null,
    publishedAt: null,
  });
  const sorted = [olderWithMoreDays, noTime, newerWithFewerDays].sort(compareWeeklyEntries);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ["zzz", "aaa", "mmm"],
  );

  const sameTimeA = makeWeeklyEntry({
    id: "alpha",
    scoredDays: 0,
    publishedAt: "2026-12-20T00:00:00.000Z",
  });
  const sameTimeB = makeWeeklyEntry({
    id: "beta",
    scoredDays: 0,
    publishedAt: "2026-12-20T00:00:00.000Z",
  });
  assert.ok(compareWeeklyEntries(sameTimeA, sameTimeB) < 0);
});

test("buildWeeklyBoard：无归档或只有非法日期归档时返回空周榜", () => {
  const expectedEmpty = { anchorDate: "", windowDays: WEEKLY_WINDOW_DAYS, days: [], entries: [] };
  assert.deepEqual(buildWeeklyBoard([]), expectedEmpty);
  assert.deepEqual(
    buildWeeklyBoard([makeArchive("2026-02-31", [makeFeedItem()]), makeArchive("not-a-date", [makeFeedItem()])]),
    expectedEmpty,
  );
  assert.equal(WEEKLY_WINDOW_DAYS, 7);
  assert.equal(WEEKLY_PER_SOURCE_CAP, 12);
});

test("buildWeeklyBoard：窗口筛选（窗口外归档不计入、anchorDate 取最大日期、days 升序、缺失日期跳过）", () => {
  const outsideWindowItem = makeFeedItem({
    id: "outside",
    url: "https://example.com/outside",
    title: "窗口外条目",
    heatScore: 100,
  });
  const firstDayItem = makeFeedItem({
    id: "first-day",
    url: "https://example.com/first-day",
    title: "窗口内较早条目",
    heatScore: 100,
  });
  const anchorDayItem = makeFeedItem({
    id: "anchor-day",
    url: "https://example.com/anchor-day",
    title: "锚点日条目",
    heatScore: 50,
  });
  const board = buildWeeklyBoard([
    makeArchive("2026-12-13", [outsideWindowItem]),
    makeArchive("2026-12-20", [anchorDayItem]),
    makeArchive("2026-12-14", [firstDayItem]),
  ]);
  assert.equal(board.anchorDate, "2026-12-20");
  assert.deepEqual(board.days, ["2026-12-14", "2026-12-20"]);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["first-day", "anchor-day"],
  );
  assert.equal(board.entries.some((entry) => entry.id === "outside"), false);
});

test("buildWeeklyBoard：同 URL 跨天合并累计 totalScore/scoredDays/daysOn/bestScore，null 不计分", () => {
  const mergedUrl = "https://example.com/merged";
  const board = buildWeeklyBoard([
    makeArchive("2026-12-18", [
      makeFeedItem({ id: "merged-d1a", url: mergedUrl, title: "第一版标题", heatScore: 100, summary: "第一版摘要" }),
      makeFeedItem({ id: "merged-d1b", url: mergedUrl, title: "当天后出现标题", heatScore: 20, summary: "当天后出现摘要" }),
    ]),
    makeArchive("2026-12-19", [
      makeFeedItem({ id: "merged-d2", url: mergedUrl, title: "第二版标题", heatScore: null, summary: "第二版摘要" }),
    ]),
    makeArchive("2026-12-20", [
      makeFeedItem({ id: "merged-d3", url: mergedUrl, title: "第三版标题", heatScore: 90, summary: "第三版摘要" }),
    ]),
  ]);
  assert.equal(board.entries.length, 1);
  const [entry] = board.entries;
  // 同一天重复只算 1 天，且以当天后出现者为当天分数（20 而非 100）
  assert.equal(entry.daysOn, 3);
  assert.equal(entry.scoredDays, 2);
  assert.equal(entry.totalScore, 20 + 90);
  assert.equal(entry.bestScore, 90);
  assert.equal(entry.heatScore, null);
});

test("buildWeeklyBoard：代表字段取窗口内最后一次出现，周榜条目 heatScore 恒为 null", () => {
  const sharedUrl = "https://example.com/rep";
  const board = buildWeeklyBoard([
    makeArchive("2026-12-19", [
      makeFeedItem({
        id: "old-id",
        url: sharedUrl,
        title: "旧标题",
        sourceId: "github-trending",
        heatLabel: "旧热度",
        heat: 10,
        heatScore: 30,
        summary: "旧摘要",
        summarySource: "feed",
        publishedAt: "2026-12-19T00:00:00.000Z",
      }),
    ]),
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "test-rep-latest",
        url: sharedUrl,
        title: "新标题",
        sourceId: "github-trending",
        heatLabel: "新热度",
        heat: 99,
        heatScore: 100,
        summary: "新摘要",
        summarySource: "ai",
        matchedSources: ["hacker-news"],
        publishedAt: "2026-12-20T08:00:00.000Z",
      }),
    ]),
  ]);
  assert.equal(board.entries.length, 1);
  const [entry] = board.entries;
  assert.equal(entry.id, "test-rep-latest");
  assert.equal(entry.title, "新标题");
  assert.equal(entry.heatLabel, "新热度");
  assert.equal(entry.heat, 99);
  assert.equal(entry.summary, "新摘要");
  assert.equal(entry.summarySource, "ai");
  assert.deepEqual(entry.matchedSources, ["hacker-news"]);
  assert.equal(entry.publishedAt, "2026-12-20T08:00:00.000Z");
  assert.equal(entry.heatScore, null);
  assert.equal(entry.totalScore, 130);
});

test("buildWeeklyBoard：跳过空白 url 条目；重复日期归档以后出现者为准", () => {
  const board = buildWeeklyBoard([
    makeArchive("2026-12-20", [
      makeFeedItem({ id: "blank-url", url: "   ", title: "空白 URL" }),
      makeFeedItem({ id: "empty-url", url: "", title: "空 URL" }),
      makeFeedItem({ id: "early-item", url: "https://example.com/early", title: "被覆盖的归档", heatScore: 100 }),
    ]),
    makeArchive("2026-12-20", [
      makeFeedItem({ id: "late-item", url: "https://example.com/late", title: "后出现的归档", heatScore: 50 }),
    ]),
  ]);
  assert.equal(board.anchorDate, "2026-12-20");
  assert.deepEqual(board.days, ["2026-12-20"]);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["late-item"],
  );
});

test("buildWeeklyBoard：从未计分条目仍保留池内，排在计分条目之后并按 publishedAt 降序 → id 升序", () => {
  const board = buildWeeklyBoard([
    makeArchive("2026-12-20", [
      makeFeedItem({
        id: "unscored-newer",
        url: "https://example.com/unscored-newer",
        heatScore: null,
        publishedAt: "2026-12-20T10:00:00.000Z",
      }),
      makeFeedItem({
        id: "unscored-older",
        url: "https://example.com/unscored-older",
        heatScore: null,
        publishedAt: "2026-12-18T10:00:00.000Z",
      }),
      makeFeedItem({
        id: "unscored-no-time",
        url: "https://example.com/unscored-no-time",
        heatScore: null,
        publishedAt: null,
      }),
      makeFeedItem({
        id: "scored-low",
        url: "https://example.com/scored-low",
        heatScore: 10,
        publishedAt: "2026-12-17T10:00:00.000Z",
      }),
      makeFeedItem({
        id: "scored-high",
        url: "https://example.com/scored-high",
        heatScore: 100,
        publishedAt: "2026-12-16T10:00:00.000Z",
      }),
      makeFeedItem({
        id: "unscored-same-time-b",
        url: "https://example.com/unscored-same-time-b",
        heatScore: null,
        publishedAt: "2026-12-18T10:00:00.000Z",
      }),
    ]),
  ]);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    [
      "scored-high",
      "scored-low",
      "unscored-newer",
      "unscored-older",
      "unscored-same-time-b",
      "unscored-no-time",
    ],
  );
  const unscoredEntry = board.entries.find((entry) => entry.id === "unscored-older");
  assert.equal(unscoredEntry?.scoredDays, 0);
  assert.equal(unscoredEntry?.totalScore, 0);
  assert.equal(unscoredEntry?.bestScore, null);
});

test("buildWeeklyBoard：单源 cap 12 只保留该源周榜排序前 12，合并后再全局排序", () => {
  const manySourceItems = Array.from({ length: 13 }, (_, index) =>
    makeFeedItem({
      id: `many-${String(index).padStart(2, "0")}`,
      url: `https://example.com/many-${index}`,
      sourceId: "github-trending",
      heatScore: 100 - index, // 100, 99, …, 88
    }),
  );
  const otherSourceItem = makeFeedItem({
    id: "other-source-item",
    url: "https://example.com/other-source-item",
    sourceId: "hacker-news",
    group: "ai-news",
    heatScore: 95,
  });
  const board = buildWeeklyBoard([makeArchive("2026-12-20", [...manySourceItems, otherSourceItem])]);
  // 12 条来自 github-trending + 1 条来自 hacker-news
  assert.equal(board.entries.length, 13);
  assert.equal(board.entries.some((entry) => entry.id === "many-12"), false);
  assert.equal(board.entries.some((entry) => entry.id === "many-11"), true);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    [
      "many-00", // 100
      "many-01", // 99
      "many-02", // 98
      "many-03", // 97
      "many-04", // 96
      "many-05", // 95（与 other-source-item 同分，按 id 升序在前）
      "other-source-item", // 95
      "many-06", // 94
      "many-07", // 93
      "many-08", // 92
      "many-09", // 91
      "many-10", // 90
      "many-11", // 89
    ],
  );
});

test("buildWeeklyBoard：options 可覆盖 windowDays 与 perSourceCap", () => {
  const board = buildWeeklyBoard(
    [
      makeArchive("2026-12-20", [
        makeFeedItem({ id: "same-source-top", url: "https://example.com/source-top", heatScore: 100 }),
        makeFeedItem({ id: "same-source-second", url: "https://example.com/source-second", heatScore: 90 }),
      ]),
      makeArchive("2026-12-18", [
        makeFeedItem({ id: "earlier-than-window", url: "https://example.com/earlier", heatScore: 80 }),
      ]),
    ],
    { windowDays: 2, perSourceCap: 1 },
  );
  assert.equal(board.windowDays, 2);
  assert.deepEqual(board.days, ["2026-12-20"]);
  assert.deepEqual(
    board.entries.map((entry) => entry.id),
    ["same-source-top"],
  );
});

test("loadWeeklyBoard：只读取合法归档文件，跳过坏 JSON、非法文件名与不存在日期", () => {
  const tempDataDir = mkdtempSync(join(tmpdir(), "ai-daily-weekly-test-"));
  try {
    const sharedUrl = "https://example.com/shared";
    writeFileSync(
      join(tempDataDir, "2026-12-19.json"),
      JSON.stringify({
        generatedAt: "2026-12-19T00:00:00.000Z",
        items: [makeFeedItem({ id: "shared-day-1", url: sharedUrl, heatScore: 100 })],
      }),
      "utf8",
    );
    writeFileSync(
      join(tempDataDir, "2026-12-20.json"),
      JSON.stringify({
        generatedAt: "2026-12-20T00:00:00.000Z",
        items: [
          makeFeedItem({ id: "shared-day-2", url: sharedUrl, title: "最后一天标题", heatScore: 50 }),
          makeFeedItem({ id: "unscored-day-2", url: "https://example.com/unscored", heatScore: null }),
        ],
      }),
      "utf8",
    );
    // 非法文件名：latest.json 与 notes.txt 不应被读入
    writeFileSync(
      join(tempDataDir, "latest.json"),
      JSON.stringify({ items: [makeFeedItem({ id: "from-latest", url: "https://example.com/latest" })] }),
      "utf8",
    );
    writeFileSync(join(tempDataDir, "notes.txt"), "not an archive", "utf8");
    // 不存在的日历日期
    writeFileSync(
      join(tempDataDir, "2026-02-31.json"),
      JSON.stringify({ items: [makeFeedItem({ id: "invalid-date", url: "https://example.com/invalid-date" })] }),
      "utf8",
    );
    // 坏 JSON
    writeFileSync(join(tempDataDir, "2026-12-18.json"), "{ not valid json", "utf8");
    // items 不是数组
    writeFileSync(join(tempDataDir, "2026-12-17.json"), JSON.stringify({ items: "nope" }), "utf8");

    const board = loadWeeklyBoard(tempDataDir);
    assert.equal(board.anchorDate, "2026-12-20");
    assert.equal(board.windowDays, WEEKLY_WINDOW_DAYS);
    assert.deepEqual(board.days, ["2026-12-19", "2026-12-20"]);
    assert.deepEqual(
      board.entries.map((entry) => entry.id),
      ["shared-day-2", "unscored-day-2"],
    );
    const sharedEntry = board.entries[0];
    assert.equal(sharedEntry.totalScore, 150);
    assert.equal(sharedEntry.daysOn, 2);
    assert.equal(sharedEntry.scoredDays, 2);
    assert.equal(sharedEntry.bestScore, 100);
    assert.equal(sharedEntry.title, "最后一天标题");
    assert.equal(sharedEntry.heatScore, null);
  } finally {
    rmSync(tempDataDir, { recursive: true, force: true });
  }
});

test("loadWeeklyBoard：目录不存在或为空时返回空周榜", () => {
  const missingDataDir = join(tmpdir(), "ai-daily-weekly-missing-dir-not-created");
  assert.deepEqual(loadWeeklyBoard(missingDataDir), {
    anchorDate: "",
    windowDays: WEEKLY_WINDOW_DAYS,
    days: [],
    entries: [],
  });

  const emptyDataDir = mkdtempSync(join(tmpdir(), "ai-daily-weekly-empty-"));
  try {
    assert.deepEqual(loadWeeklyBoard(emptyDataDir), {
      anchorDate: "",
      windowDays: WEEKLY_WINDOW_DAYS,
      days: [],
      entries: [],
    });
  } finally {
    rmSync(emptyDataDir, { recursive: true, force: true });
  }
});
