import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFocusBoards } from "../src/lib/focus-archives.ts";
import { readArchiveFiles } from "../src/lib/archive-files.ts";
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

function writeArchiveFile(dataDir: string, fileName: string, content: unknown): void {
  writeFileSync(
    join(dataDir, fileName),
    typeof content === "string" ? content : JSON.stringify(content),
    "utf8",
  );
}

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
    // load-2 发布晚于锚点归档 generatedAt（2026-12-20T00:00Z）→ 时效 0
    assert.equal(boards.daily.entries[0].focusScore, 30);
    assert.deepEqual(boards.daily.entries[0].reasons, []);

    assert.equal(boards.weekly.anchorDate, "2026-12-20");
    assert.deepEqual(boards.weekly.days, ["2026-12-19", "2026-12-20"]);
    assert.equal(boards.weekly.candidateCount, 2);
    assert.deepEqual(
      boards.weekly.entries.map((entry) => entry.id),
      ["load-1", "load-2"],
    );
    // load-1：60 热度 + 10 时效（距锚点 generatedAt 16h）；load-2：30 + 0（未来时间戳）
    assert.equal(boards.weekly.entries[0].focusScore, 70);
    assert.deepEqual(boards.weekly.entries[0].reasons, ["top-of-source", "fresh"]);
    assert.equal(boards.weekly.entries[1].focusScore, 30);
    assert.equal(boards.monthly.period, "monthly");
    assert.deepEqual(boards.monthly.days, ["2026-12-19", "2026-12-20"]);
    // 月榜时效恒 0：load-1 = 60，load-2 = 30
    assert.equal(boards.monthly.entries[0].focusScore, 60);
    assert.equal(boards.monthly.entries[1].focusScore, 30);
  } finally {
    rmSync(tempDataDir, { recursive: true, force: true });
  }
});

test("loadFocusBoards：透传归档顶层 generatedAt 作为日界锚点，缺失或非法时回退东八区日界", () => {
  const tempDataDir = mkdtempSync(join(tmpdir(), "ai-daily-focus-generated-at-"));
  try {
    // 锚点归档 generatedAt 12:00Z：official 条目 13:00Z 晚于锚点 → 不入选
    writeArchiveFile(tempDataDir, "2026-12-20.json", {
      generatedAt: "2026-12-20T12:00:00.000Z",
      items: [
        makeFeedItem({
          id: "official-after-generated-at",
          title: "official after story",
          url: "https://openai.com/after",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T13:00:00.000Z",
        }),
      ],
    });
    const anchoredBoards = loadFocusBoards(tempDataDir);
    assert.equal(anchoredBoards.daily.candidateCount, 0);
    assert.deepEqual(anchoredBoards.daily.entries, []);

    // 非法 generatedAt（非 ISO）→ 省略并回退 15:59:59.999Z，同一条目保留且新鲜
    writeArchiveFile(tempDataDir, "2026-12-20.json", {
      generatedAt: "2026-12-20",
      items: [
        makeFeedItem({
          id: "official-after-generated-at",
          title: "official after story",
          url: "https://openai.com/after",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T13:00:00.000Z",
        }),
      ],
    });
    const fallbackBoards = loadFocusBoards(tempDataDir);
    assert.equal(fallbackBoards.daily.candidateCount, 1);
    assert.deepEqual(
      fallbackBoards.daily.entries.map((entry) => entry.id),
      ["official-after-generated-at"],
    );
    assert.equal(fallbackBoards.daily.entries[0].focusScore, 40); // 30 + 10
    assert.deepEqual(fallbackBoards.daily.entries[0].reasons, ["fresh"]);

    // 带时区偏移的合法 ISO 字符串同样透传
    writeArchiveFile(tempDataDir, "2026-12-20.json", {
      generatedAt: "2026-12-20T20:00:00+08:00", // = 12:00Z
      items: [
        makeFeedItem({
          id: "official-after-generated-at",
          title: "official after story",
          url: "https://openai.com/after",
          sourceId: "openai-news",
          group: "official",
          heatScore: 50,
          publishedAt: "2026-12-20T13:00:00.000Z",
        }),
      ],
    });
    const offsetBoards = loadFocusBoards(tempDataDir);
    assert.equal(offsetBoards.daily.candidateCount, 0);
  } finally {
    rmSync(tempDataDir, { recursive: true, force: true });
  }
});

test("readArchiveFiles：按文件名升序读取，跳过非法文件与非对象条目，generatedAt 仅接受可解析 ISO 字符串", () => {
  const tempDataDir = mkdtempSync(join(tmpdir(), "ai-daily-archive-files-"));
  try {
    writeArchiveFile(tempDataDir, "2026-12-20.json", {
      generatedAt: "2026-12-20T12:00:00.000Z",
      items: [
        makeFeedItem({ id: "valid-item" }),
        null,
        "not an item",
        42,
      ],
    });
    writeArchiveFile(tempDataDir, "2026-12-19.json", {
      generatedAt: "not-a-timestamp",
      items: [makeFeedItem({ id: "valid-item-19" })],
    });
    writeArchiveFile(tempDataDir, "2026-12-18.json", { items: [makeFeedItem({ id: "valid-item-18" })] });
    writeArchiveFile(tempDataDir, "2026-12-17.json", { items: "nope" });
    writeArchiveFile(tempDataDir, "2026-12-16.json", "{ broken json");
    writeArchiveFile(tempDataDir, "2026-02-31.json", { items: [makeFeedItem()] });
    writeArchiveFile(tempDataDir, "latest.json", { items: [makeFeedItem()] });
    writeArchiveFile(tempDataDir, "notes.txt", "not an archive");

    const archives = readArchiveFiles(tempDataDir);
    assert.deepEqual(
      archives.map((archive) => archive.date),
      ["2026-12-18", "2026-12-19", "2026-12-20"],
    );

    const [dec18, dec19, dec20] = archives;
    assert.equal(dec18.generatedAt, undefined);
    assert.equal(dec18.items.length, 1);
    assert.equal(dec18.items[0].id, "valid-item-18");

    assert.equal(dec19.generatedAt, undefined);
    assert.equal(dec19.items.length, 1);

    assert.equal(dec20.generatedAt, "2026-12-20T12:00:00.000Z");
    assert.deepEqual(
      dec20.items.map((item) => item.id),
      ["valid-item"],
    );

    // 目录不存在时返回空数组
    assert.deepEqual(
      readArchiveFiles(join(tmpdir(), "ai-daily-archive-files-missing-dir")),
      [],
    );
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

test("loadFocusBoards：从 latest.json 的 sources 构造 sourceGroupById，matchedSources 按真实分组计入后月榜排序变化", () => {
  const tempDataDir = mkdtempSync(join(tmpdir(), "ai-daily-focus-source-group-"));
  try {
    writeArchiveFile(tempDataDir, "2026-12-20.json", {
      items: [
        makeFeedItem({
          id: "alpha-matched-official",
          title: "alpha story one",
          url: "https://example.com/alpha-matched-official",
          sourceId: "hacker-news",
          group: "ai-news",
          heatScore: 80,
          matchedSources: ["yt-openai"],
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
        makeFeedItem({
          id: "beta-plain",
          title: "beta report two",
          url: "https://example.com/beta-plain",
          sourceId: "techmeme",
          group: "ai-news",
          heatScore: 100,
          publishedAt: "2026-12-20T08:00:00.000Z",
        }),
      ],
    });
    // 没有 latest.json：映射为空，alpha 无 official 首发分（48 + 10 共现 = 58）< beta（60）
    const withoutMapping = loadFocusBoards(tempDataDir);
    assert.deepEqual(
      withoutMapping.monthly.entries.map((entry) => entry.id),
      ["beta-plain", "alpha-matched-official"],
    );
    assert.equal(withoutMapping.monthly.entries[1].focusScore, 58);

    // latest.json 声明 yt-openai 属于 official：alpha 多 10 首发分（68）→ 超过 beta（60）
    writeArchiveFile(tempDataDir, "latest.json", {
      generatedAt: "2026-12-20T12:00:00.000Z",
      sources: [
        { id: "hacker-news", group: "ai-news" },
        { id: "techmeme", group: "ai-news" },
        { id: "yt-openai", group: "official" },
      ],
      items: [],
    });
    const withMapping = loadFocusBoards(tempDataDir);
    assert.deepEqual(
      withMapping.monthly.entries.map((entry) => entry.id),
      ["alpha-matched-official", "beta-plain"],
    );
    const alphaEntry = withMapping.monthly.entries[0];
    assert.equal(alphaEntry.focusScore, 68); // 48 热度 + 10 共现 + 10 首发
    assert.deepEqual(alphaEntry.reasons, ["multi-source", "official-first"]);

    // latest.json 损坏：不抛错，映射按空对象回退
    writeArchiveFile(tempDataDir, "latest.json", "{ broken json");
    const brokenMapping = loadFocusBoards(tempDataDir);
    assert.deepEqual(
      brokenMapping.monthly.entries.map((entry) => entry.id),
      ["beta-plain", "alpha-matched-official"],
    );
  } finally {
    rmSync(tempDataDir, { recursive: true, force: true });
  }
});
