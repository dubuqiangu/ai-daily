import test from "node:test";
import assert from "node:assert/strict";
import {
  TOP_BOARD_PAYLOAD_VERSION,
  decodeTopBoardPayload,
  encodeTopBoardPayload,
  projectTopBoardItem,
} from "../src/lib/top-board-payload.ts";
import type { FeedItem } from "../src/lib/types.ts";
import type { WeeklyBoardEntry } from "../src/lib/weekly-board.ts";

function makeFeedItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: "payload-item",
    title: "示例标题",
    url: "https://example.com/payload-item",
    sourceId: "hacker-news",
    group: "ai-news",
    heat: 320,
    heatLabel: "320 points",
    heatScore: 88,
    matchedSources: [],
    publishedAt: "2026-12-20T08:00:00.000Z",
    summary: "一段摘要",
    summarySource: "feed",
    ...overrides,
  };
}

function makeWeeklyEntry(overrides: Partial<WeeklyBoardEntry> = {}): WeeklyBoardEntry {
  return {
    ...makeFeedItem({ heatScore: null }),
    heatScore: null,
    totalScore: 120,
    daysOn: 2,
    scoredDays: 1,
    bestScore: 88,
    ...overrides,
  };
}

test("encodeTopBoardPayload / decodeTopBoardPayload：round-trip 保留 TopBoard 与 ItemRow 消费的全部字段", () => {
  const dailyItem = makeFeedItem({
    id: "daily-a",
    matchedSources: ["techmeme", "aihot"],
  });
  const weeklyShared = makeWeeklyEntry({
    ...dailyItem,
    heatScore: null,
    totalScore: 180,
    daysOn: 2,
    scoredDays: 2,
    bestScore: 100,
  });
  const weeklyOnly = makeWeeklyEntry({
    id: "weekly-only",
    title: "只在周榜出现的条目",
    url: "https://example.com/weekly-only",
    sourceId: "techmeme",
    heat: null,
    heatLabel: null,
    summary: "周榜独有摘要",
    summarySource: "ai",
    matchedSources: ["hacker-news"],
    totalScore: 90,
    daysOn: 1,
    scoredDays: 1,
  });
  const payload = encodeTopBoardPayload({
    items: [dailyItem],
    weekly: {
      anchorDate: "2026-12-20",
      windowDays: 7,
      days: ["2026-12-14", "2026-12-20"],
      entries: [weeklyShared, weeklyOnly],
    },
    sources: [
      { id: "hacker-news", label: "Hacker News", site: "https://news.ycombinator.com/" },
      { id: "techmeme", label: "Techmeme" },
    ],
    nowIso: "2026-12-20T12:00:00.000Z",
  });
  assert.ok(payload.startsWith(TOP_BOARD_PAYLOAD_VERSION));

  const decoded = decodeTopBoardPayload(payload);
  assert.deepEqual(decoded.items, [projectTopBoardItem(dailyItem)]);
  assert.equal(decoded.nowIso, "2026-12-20T12:00:00.000Z");
  assert.equal(decoded.weekly.anchorDate, "2026-12-20");
  assert.equal(decoded.weekly.windowDays, 7);
  assert.deepEqual(decoded.weekly.days, ["2026-12-14", "2026-12-20"]);
  assert.equal(decoded.weekly.entries.length, 2);

  const [decodedShared, decodedWeeklyOnly] = decoded.weekly.entries;
  assert.deepEqual(decodedShared, {
    ...projectTopBoardItem(dailyItem),
    heatScore: null,
    totalScore: 180,
    daysOn: 2,
    scoredDays: 2,
    bestScore: null,
  });
  assert.deepEqual(decodedWeeklyOnly, {
    ...projectTopBoardItem(weeklyOnly),
    heatScore: null,
    totalScore: 90,
    daysOn: 1,
    scoredDays: 1,
    bestScore: null,
  });
  assert.deepEqual(decoded.sources, [
    { id: "hacker-news", label: "Hacker News", site: "https://news.ycombinator.com/" },
    { id: "techmeme", label: "Techmeme" },
  ]);
  assert.equal("site" in decoded.sources[1], false);
});

test("encodeTopBoardPayload：特殊字符（~ | 换行 引号 实体 控制字符 行分隔符）可无损还原且 payload 不含会被 HTML 实体转义的字符", () => {
  const trickyTitle = 'a|b~c"d&e<f>g\'h\\i\tj\nk\rl\u0001m\u2028n,o';
  const item = makeFeedItem({
    id: "tricky-item",
    title: trickyTitle,
    url: "https://example.com/tricky?a=1&b=2",
    summary: "摘要里有 | 和 ~ 以及\n换行 \"引号\" '单引号' <tag> & 符号 \\ 反斜杠",
    matchedSources: ["a,b", "c|d", "e~f"],
  });
  const payload = encodeTopBoardPayload({
    items: [item],
    weekly: { anchorDate: "2026-12-20", windowDays: 7, days: [], entries: [] },
    sources: [{ id: "s,1", label: "源|名~称" }],
    nowIso: "2026-12-20T12:00:00.000Z",
  });

  // payload 是属性文本的一部分：不能出现会触发 HTML 实体转义的字符与原始控制字符
  for (const forbidden of ['"', "&", "'", "<", ">", "\\", "\r", "\t", "\u0001", "\u2028"]) {
    assert.equal(payload.includes(forbidden), false, `payload 不应包含 ${JSON.stringify(forbidden)}`);
  }
  // 换行只作为行分隔符出现，字段内换行已转义：头部 4 行 + 条目 1 + 周榜计数 1 + 来源计数 1 + 来源 1
  assert.equal(payload.split("\n").length, 4 + 1 + 1 + 1 + 1);

  const decoded = decodeTopBoardPayload(payload);
  assert.equal(decoded.items[0].title, trickyTitle);
  assert.equal(decoded.items[0].url, item.url);
  assert.equal(decoded.items[0].summary, item.summary);
  assert.deepEqual(decoded.items[0].matchedSources, ["a,b", "c|d", "e~f"]);
  assert.equal(decoded.sources[0].id, "s,1");
  assert.equal(decoded.sources[0].label, "源|名~称");
});

test("encodeTopBoardPayload：周榜独有条目不进入日榜 items；日榜条目与周榜字段不同时各自成行", () => {
  const dailyItem = makeFeedItem({ id: "daily-x", title: "日榜标题" });
  const weeklyEntry = makeWeeklyEntry({
    id: "daily-x",
    title: "周榜代表标题（窗口内最后一次出现）",
    url: dailyItem.url,
    sourceId: dailyItem.sourceId,
    heatScore: null,
    totalScore: 200,
    daysOn: 3,
    scoredDays: 2,
  });
  const decoded = decodeTopBoardPayload(
    encodeTopBoardPayload({
      items: [dailyItem],
      weekly: {
        anchorDate: "2026-12-20",
        windowDays: 7,
        days: ["2026-12-20"],
        entries: [weeklyEntry],
      },
      sources: [],
    }),
  );
  assert.equal(decoded.items.length, 1);
  assert.equal(decoded.items[0].title, "日榜标题");
  assert.equal(decoded.items[0].heatScore, 88);
  assert.equal(decoded.weekly.entries.length, 1);
  assert.equal(decoded.weekly.entries[0].title, "周榜代表标题（窗口内最后一次出现）");
  assert.equal(decoded.weekly.entries[0].heatScore, null);
  assert.equal(decoded.weekly.entries[0].totalScore, 200);
  assert.equal(decoded.weekly.entries[0].daysOn, 3);
  assert.equal(decoded.weekly.entries[0].scoredDays, 2);
  assert.equal(decoded.nowIso, undefined);
});

test("decodeTopBoardPayload：空串 / 版本不符 / 结构损坏时返回空数据不抛错", () => {
  for (const broken of ["", "topboard-v0\n...", TOP_BOARD_PAYLOAD_VERSION]) {
    const decoded = decodeTopBoardPayload(broken);
    assert.deepEqual(decoded.items, []);
    assert.deepEqual(decoded.sources, []);
    assert.deepEqual(decoded.weekly.entries, []);
    assert.equal(decoded.weekly.windowDays, 7);
    assert.equal(decoded.weekly.anchorDate, "");
  }
});

test("projectTopBoardItem：只保留消费字段，缺失 / 非法值归一为 null，过滤空 matchedSources", () => {
  const projected = projectTopBoardItem({
    id: "proj-1",
    title: "投影",
    url: "https://example.com/proj",
    sourceId: "hacker-news",
    group: "ai-news",
    heat: null,
    heatLabel: undefined as unknown as string | null,
    heatScore: Number.NaN,
    matchedSources: ["techmeme", "", "aihot"] as string[],
    publishedAt: null,
    summary: undefined as unknown as string | null,
    summarySource: undefined,
  } as unknown as FeedItem);
  assert.deepEqual(projected, {
    id: "proj-1",
    title: "投影",
    url: "https://example.com/proj",
    sourceId: "hacker-news",
    group: "ai-news",
    heat: null,
    heatLabel: null,
    heatScore: null,
    summary: null,
    summarySource: null,
    matchedSources: ["techmeme", "aihot"],
    publishedAt: null,
  });
});
