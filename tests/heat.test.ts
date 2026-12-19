import test from "node:test";
import assert from "node:assert/strict";
import { computeHeatScores, rankItems } from "../scripts/lib/heat.ts";
import type { FeedItem } from "../scripts/lib/types.ts";

function makeItem(id: string, overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id,
    title: id,
    url: `https://example.com/${id}`,
    sourceId: "source-a",
    group: "ai-news",
    heat: null,
    heatLabel: null,
    publishedAt: null,
    summary: null,
    ...overrides,
  };
}

test("heatScore 按源内名次：第 1 名 100，第 2 名 90 … 第 10 名 10，第 11 名起 0", () => {
  const items = Array.from({ length: 11 }, (_, index) =>
    makeItem(`i${index}`, { heat: 100 - index }),
  );
  const scored = computeHeatScores(items);
  assert.equal(scored[0].heatScore, 100);
  assert.equal(scored[1].heatScore, 90);
  assert.equal(scored[9].heatScore, 10);
  assert.equal(scored[10].heatScore, 0);
});

test("heat 相同按 publishedAt 降序排名", () => {
  const scored = computeHeatScores([
    makeItem("older", { heat: 50, publishedAt: "2026-12-18T00:00:00Z" }),
    makeItem("newer", { heat: 50, publishedAt: "2026-12-19T00:00:00Z" }),
    makeItem("middle", { heat: 50, publishedAt: "2026-12-18T12:00:00Z" }),
  ]);
  const byId = new Map(scored.map((item) => [item.id, item.heatScore]));
  assert.equal(byId.get("newer"), 100);
  assert.equal(byId.get("middle"), 90);
  assert.equal(byId.get("older"), 80);
});

test("无 heat 的条目 heatScore 为 null，且不占名次", () => {
  const scored = computeHeatScores([
    makeItem("no-heat", { heat: null }),
    makeItem("top", { heat: 10 }),
    makeItem("second", { heat: 5 }),
  ]);
  const byId = new Map(scored.map((item) => [item.id, item.heatScore]));
  assert.equal(byId.get("no-heat"), null);
  assert.equal(byId.get("top"), 100);
  assert.equal(byId.get("second"), 90);
});

test("按 sourceId 分别排名", () => {
  const scored = computeHeatScores([
    makeItem("a1", { sourceId: "a", heat: 10 }),
    makeItem("a2", { sourceId: "a", heat: 5 }),
    makeItem("b1", { sourceId: "b", heat: 1 }),
  ]);
  const byId = new Map(scored.map((item) => [item.id, item.heatScore]));
  assert.equal(byId.get("a1"), 100);
  assert.equal(byId.get("a2"), 90);
  assert.equal(byId.get("b1"), 100);
});

test("rankItems：heatScore 降序 → publishedAt 降序 → id；无 heatScore 排后按时间", () => {
  const ranked = rankItems([
    makeItem("unscored-newer", { heatScore: null, publishedAt: "2026-12-19T10:00:00Z" }),
    makeItem("score-90", { heatScore: 90, publishedAt: "2026-12-18T00:00:00Z" }),
    makeItem("score-100-old", { heatScore: 100, publishedAt: "2026-12-17T00:00:00Z" }),
    makeItem("score-100-new", { heatScore: 100, publishedAt: "2026-12-18T00:00:00Z" }),
    makeItem("unscored-older", { heatScore: null, publishedAt: "2026-12-17T10:00:00Z" }),
  ]);
  assert.deepEqual(
    ranked.map((item) => item.id),
    ["score-100-new", "score-100-old", "score-90", "unscored-newer", "unscored-older"],
  );
});
